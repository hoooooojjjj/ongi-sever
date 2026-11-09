import {
  Inject,
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from "@nestjs/common";
import { Config } from "../../../platform/config";
import { CONFIG, REPOSITORY, STORAGE } from "../../../platform/common/tokens";
import { Repository, Storage } from "./jobs.types";
import { OcrService } from "../ocr/ocr.service";
import { ServiceError } from "../../../platform/common/service-error";

@Injectable()
export class OcrWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setTimeout>;
  private stopping = false;
  private running?: Promise<void>;
  private log = new Logger("OcrWorker");
  constructor(
    @Inject(CONFIG) private c: Config,
    @Inject(REPOSITORY) private repo: Repository,
    @Inject(STORAGE) private storage: Storage,
    @Inject(OcrService) private ocr: OcrService,
  ) {}
  onModuleInit() {
    if (this.c.WORKER_ENABLED) this.schedule(0);
  }
  private schedule(ms: number) {
    this.timer = setTimeout(() => {
      this.running = this.tick()
        .catch(() => {
          this.log.warn("WORKER_INFRASTRUCTURE_ERROR");
        })
        .finally(() => {
          if (!this.stopping) this.schedule(this.c.POLL_MS);
        });
    }, ms);
  }
  async onModuleDestroy() {
    this.stopping = true;
    if (this.timer) clearTimeout(this.timer);
    await this.running;
  }
  async tick() {
    const job = await this.repo.claim();
    if (!job) return;
    for (const page of await this.repo.pages(job.id)) {
      if (this.stopping) return;
      if (page.status !== "pending") continue;
      if (!(await this.repo.renew(job))) return;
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
      if (!(await this.repo.save(job, page, result, error, retry))) return;
    }
    await this.repo.finish(job);
  }
}
