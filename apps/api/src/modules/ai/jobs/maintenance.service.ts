import {
  Inject,
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from "@nestjs/common";
import { Config } from "../../../platform/config";
import { CONFIG, REPOSITORY, STORAGE } from "../../../platform/common/tokens";
import { Repository, Storage } from "./jobs.types";
import { cleanup } from "../supabase";
@Injectable()
export class Maintenance implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setTimeout>;
  private running?: Promise<void>;
  private stopping = false;
  private log = new Logger("Maintenance");
  constructor(
    @Inject(CONFIG) private c: Config,
    @Inject(REPOSITORY) private repo: Repository,
    @Inject(STORAGE) private storage: Storage,
  ) {}
  onModuleInit() {
    if (this.c.WORKER_ENABLED) this.schedule();
  }
  private schedule() {
    this.timer = setTimeout(() => {
      this.running = cleanup(this.repo, this.storage)
        .then((result) => {
          if (result.failedJobs) this.log.warn("CLEANUP_RETRY_REQUIRED");
        })
        .catch(() => {
          this.log.warn("CLEANUP_INFRASTRUCTURE_ERROR");
        })
        .finally(() => {
          if (!this.stopping) this.schedule();
        });
    }, 300000);
  }
  async onModuleDestroy() {
    this.stopping = true;
    if (this.timer) clearTimeout(this.timer);
    await this.running;
  }
}
