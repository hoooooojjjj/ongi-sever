import {
  Inject,
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from "@nestjs/common";
import { Config } from "./config";
import {
  CONFIG,
  REPOSITORY,
  STORAGE,
  PROVIDER,
  Repository,
  Storage,
  OcrProvider,
  ServiceError,
} from "./types";
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
@Injectable()
export class OcrWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setTimeout>;
  private stopping = false;
  private running?: Promise<void>;
  private lastCall = 0;
  private log = new Logger("OcrWorker");
  constructor(
    @Inject(CONFIG) private c: Config,
    @Inject(REPOSITORY) private repo: Repository,
    @Inject(STORAGE) private storage: Storage,
    @Inject(PROVIDER) private provider: OcrProvider,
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
        await pause(
          Math.max(
            0,
            this.c.PROVIDER_MIN_INTERVAL_MS - (Date.now() - this.lastCall),
          ),
        );
        // Renew after I/O and before a potentially billed external call.
        if (!(await this.repo.renew(job))) return;
        this.lastCall = Date.now();
        result = await this.provider.recognize(image, page.id);
        result.warnings = [
          ...new Set([...page.image_info.warnings, ...result.warnings]),
        ];
        if (page.image_info.warnings.length && result.quality === "unverified")
          result.quality = "needs_review";
        if (
          page.image_info.warnings.includes("LOW_RESOLUTION") &&
          page.image_info.warnings.includes("POSSIBLE_BLUR")
        )
          result.quality = "recapture_required";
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
