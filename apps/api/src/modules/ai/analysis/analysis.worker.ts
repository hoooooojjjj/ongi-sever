import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { Config } from "../../../platform/config";
import { CONFIG } from "../../../platform/common/tokens";
import { ServiceError } from "../../../platform/common/service-error";
import {
  ANALYSIS_REPOSITORY,
  ANALYZERS,
  AnalysisRepository,
  AnalysisTask,
  AnalyzerRegistry,
} from "./analysis.types";
import { AnalysisService } from "./analysis.service";
import { analyzerSpec, hash, validateResult } from "./analyzers";
@Injectable()
export class AnalysisWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setTimeout>;
  private running?: Promise<void>;
  private stopping = false;
  private idleStreak = 0;
  private wokeDuringRun = false;
  private unsubJob?: () => void;
  private readonly log = new Logger("AnalysisWorker");
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    @Inject(ANALYSIS_REPOSITORY) private readonly repo: AnalysisRepository,
    @Inject(ANALYZERS) private readonly analyzers: AnalyzerRegistry,
    @Inject(AnalysisService) private readonly service: AnalysisService,
  ) {}
  onModuleInit() {
    if (this.config.WORKER_ENABLED && this.config.ANALYSIS_WORKER_ENABLED) {
      this.unsubJob = this.service.onJobCreated(() => this.wake());
      this.schedule(0);
    }
  }
  private backoffMs() {
    this.idleStreak = Math.min(this.idleStreak + 1, 4);
    return Math.min(
      30000,
      this.config.POLL_MS * 15,
      this.config.POLL_MS * 2 ** this.idleStreak,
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
      let nextMs = this.config.POLL_MS;
      this.running = this.tick()
        .then((worked) => {
          if (worked || this.wokeDuringRun) {
            this.idleStreak = 0;
            nextMs = this.wokeDuringRun ? 0 : this.config.POLL_MS;
          } else {
            nextMs = this.backoffMs();
          }
        })
        .catch(() => {
          this.log.warn("ANALYSIS_INFRASTRUCTURE_ERROR");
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
    const tasks = await this.repo.claim(
      2,
      this.config.LEASE_SECONDS,
      this.config.ANALYSIS_MAX_ATTEMPTS,
    );
    if (!tasks.length) return false;
    // Each task persists its own result even if its sibling fails.
    const settled = await Promise.allSettled(
      tasks.map((task) => this.run(task)),
    );
    if (settled.some((r) => r.status === "rejected"))
      throw new ServiceError("ANALYSIS_INFRASTRUCTURE_ERROR", true);
    return true;
  }
  private async run(task: AnalysisTask) {
    const job = await this.repo.get(task.job_id);
    if (!job || Date.parse(job.expires_at) <= Date.now()) return;
    let status: "completed" | "blocked" | "failed" = "blocked";
    let result = null,
      code: string | null = null,
      retry = false;
    const analyzer = this.analyzers[task.kind];
    try {
      if (!analyzer || !task.spec) code = "GUIDELINE_NOT_CONFIGURED";
      else if (hash(analyzerSpec(analyzer)) !== hash(task.spec))
        code = "ANALYZER_VERSION_CHANGED";
      else {
        const inputs = await Promise.all(
          job.inputs.map((ref) => this.service.transcript(job.principal, ref)),
        );
        if (
          inputs.some(
            (input, i) => input.ref.contentHash !== job.inputs[i].contentHash,
          )
        )
          code = "INPUT_CHANGED";
        else if (
          inputs.some(
            (input) =>
              !input.pages.some((p) =>
                p.text.replace(/\[판독불가\]/g, "").trim(),
              ),
          )
        )
          code = "INPUT_UNREADABLE";
        else {
          if (
            this.stopping ||
            !(await this.repo.renew(task, this.config.LEASE_SECONDS))
          )
            return;
          const abort = new AbortController();
          let timer: ReturnType<typeof setTimeout> | undefined;
          try {
            const output = await Promise.race([
              analyzer.analyze(
                { kind: task.kind, transcripts: inputs },
                abort.signal,
              ),
              new Promise<never>((_resolve, reject) => {
                timer = setTimeout(() => {
                  abort.abort();
                  reject(new ServiceError("ANALYSIS_TIMEOUT", true));
                }, this.config.ANALYSIS_TIMEOUT_MS);
              }),
            ]);
            result = validateResult(task.kind, output, inputs, task.spec);
            status = "completed";
          } finally {
            if (timer) clearTimeout(timer);
          }
        }
      }
    } catch (e) {
      if (
        e instanceof Error &&
        [
          "OCR_JOB_NOT_FOUND",
          "OCR_VERSION_MISMATCH",
          "OCR_NOT_COMPLETED",
          "OCR_DOCUMENT_TYPE_MISMATCH",
        ].includes(e.message)
      ) {
        status = "blocked";
        code = "INPUT_CHANGED";
      } else {
        status = "failed";
        code =
          e instanceof ServiceError && /^[A-Z0-9_]{1,80}$/.test(e.code)
            ? e.code
            : "ANALYSIS_INTERNAL_ERROR";
        retry = e instanceof ServiceError && e.retryable;
      }
    }
    await this.repo.save(
      task,
      status,
      result,
      code,
      retry,
      Math.min(3600, this.config.RETRY_BASE_SECONDS * 2 ** (task.attempts - 1)),
      this.config.ANALYSIS_MAX_ATTEMPTS,
    );
  }
}
