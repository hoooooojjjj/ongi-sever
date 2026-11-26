import {
  Inject,
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Optional,
  Logger,
} from "@nestjs/common";
import { Config } from "../../../platform/config";
import { CONFIG, REPOSITORY, STORAGE } from "../../../platform/common/tokens";
import { Repository, Storage } from "./jobs.types";
import { OcrService } from "../ocr/ocr.service";
import { ServiceError } from "../../../platform/common/service-error";
import { JobsService } from "./jobs.service";

@Injectable()
export class OcrWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setTimeout>;
  private stopping = false;
  private running?: Promise<void>;
  private idleStreak = 0;
  private wokeDuringRun = false;
  private unsubJob?: () => void;
  private log = new Logger("OcrWorker");
  constructor(
    @Inject(CONFIG) private c: Config,
    @Inject(REPOSITORY) private repo: Repository,
    @Inject(STORAGE) private storage: Storage,
    @Inject(OcrService) private ocr: OcrService,
    @Optional() @Inject(JobsService) private jobs?: JobsService,
  ) {}
  onModuleInit() {
    if (this.c.WORKER_ENABLED) {
      this.unsubJob = this.jobs?.onJobCreated(() => this.wake());
      this.schedule(0);
    }
  }
  private backoffMs() {
    this.idleStreak = Math.min(this.idleStreak + 1, 4);
    return Math.min(
      30000,
      this.c.POLL_MS * 15,
      this.c.POLL_MS * 2 ** this.idleStreak,
    );
  }
  wake() {
    if (this.stopping) return;
    this.idleStreak = 0;
    if (this.running) {
      this.wokeDuringRun = true;
      return;
    }
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
      this.schedule(0);
    }
  }
  private schedule(ms: number) {
    if (this.stopping) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.wokeDuringRun = false;
      let nextMs = this.c.POLL_MS;
      this.running = this.tick()
        .then((worked) => {
          if (worked || this.wokeDuringRun) {
            this.idleStreak = 0;
            nextMs = this.wokeDuringRun ? 0 : this.c.POLL_MS;
          } else {
            nextMs = this.backoffMs();
          }
        })
        .catch(() => {
          this.log.warn("WORKER_INFRASTRUCTURE_ERROR");
          nextMs = this.backoffMs();
        })
        .finally(() => {
          this.running = undefined;
          if (!this.stopping) this.schedule(nextMs);
        });
    }, ms);
  }
  async onModuleDestroy() {
    this.stopping = true;
    this.unsubJob?.();
    if (this.timer) clearTimeout(this.timer);
    await this.running;
  }
  async tick(): Promise<boolean> {
    const job = await this.repo.claim();
    if (!job) return false;
    for (const page of await this.repo.pages(job.id)) {
      if (this.stopping) return true;
      if (page.status !== "pending") continue;
      if (!(await this.repo.renew(job))) return true;
      let result = null,
        error: string | null = null,
        retry = false;
      try {
        const image = await this.storage.download(page.processed_path);
        result = await this.ocr.recognizePrepared(
          image,
          page.id,
          page.image_info,
          () => this.repo.renew(job),
        );
      } catch (e) {
        const failure =
          e instanceof ServiceError
            ? e
            : new ServiceError("OCR_INTERNAL_ERROR");
        error = failure.code;
        retry = failure.retryable;
      }
      if (!(await this.repo.save(job, page, result, error, retry))) return true;
    }
    await this.repo.finish(job);
    return true;
  }
}
