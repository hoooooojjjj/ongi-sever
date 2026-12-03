import { Config } from "../../platform/config";
import { CONFIG } from "../../platform/common/tokens";
import { ImageProcessor } from "./ocr/image.processor";
import { AnalysisTestGate } from "./analysis/analysis-test-gate";
import { judgeRisk } from "./analysis/risk.analyzer";
import { judgeNecessity } from "./analysis/necessity.analyzer";
import { judgeRewrite } from "./analysis/rewrite.analyzer";
import { RiskRagService } from "./rag/risk-rag.service";
import type { Transcript } from "./analysis/analysis.types";
import { ServiceError } from "../../platform/common/service-error";
export interface AiDocumentSnapshot {
  id: string;
  version: number;
  contentHash: string;
  role: "incoming" | "reply";
  pages: Transcript["pages"];
}
import {
  BadRequestException,
  Inject,
  Injectable,
  Optional,
} from "@nestjs/common";
import { JobsService } from "./jobs/jobs.service";
import {
  AnalysisService,
  preReplySchema,
  postReplySchema,
} from "./analysis/analysis.service";

/** In-process integration boundary. principal must come from verified server-side identity. */
@Injectable()
export class AiGateway {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    @Inject(ImageProcessor) private readonly images: ImageProcessor,
    @Inject(AnalysisTestGate) private readonly gate: AnalysisTestGate,
    @Inject(JobsService) private readonly jobs: JobsService,
    @Inject(AnalysisService) private readonly analysis: AnalysisService,
    @Optional()
    @Inject(RiskRagService)
    private readonly riskRag?: RiskRagService,
  ) {}
  validateImage(buffer: Buffer) {
    return this.images.prepare(buffer);
  }
  /** Snapshot execution has no DB writes. Legacy OCR references are an internal judge adapter only. */
  async analyzeSnapshot(
    kind: "risk" | "replyNecessity" | "rewrite",
    documents: AiDocumentSnapshot[],
  ) {
    if (
      (kind === "risk"
        ? this.config.RISK_MODE
        : kind === "rewrite"
          ? this.config.REWRITE_MODE
          : this.config.REPLY_NECESSITY_MODE) !== "temporary"
    )
      throw new ServiceError("GUIDELINE_NOT_CONFIGURED");
    if (
      documents
        .flatMap((d) => d.pages)
        .reduce((n, p) => n + Array.from(p.text).length, 0) > 20000
    )
      throw new ServiceError("ANALYSIS_INPUT_LIMIT");
    const release = this.gate.acquire(),
      abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const inputs = documents.map((d) => ({
        ref: {
          role: d.role,
          ocrJobId: d.id,
          resultVersion: d.version,
          contentHash: d.contentHash,
        },
        pages: d.pages,
      }));
      const ragReferences =
        kind === "risk" && this.riskRag
          ? await this.riskRag.retrieve(inputs)
          : [];
      return await Promise.race([
        (kind === "risk"
          ? (
              riskInputs: Transcript[],
              key: string,
              model: string,
              signal: AbortSignal,
            ) =>
              judgeRisk(
                riskInputs,
                key,
                model,
                signal,
                undefined,
                ragReferences,
              )
          : kind === "rewrite"
            ? judgeRewrite
            : (
                inputs: Transcript[],
                key: string,
                model: string,
                signal: AbortSignal,
              ) => judgeNecessity(inputs, key, model, signal, undefined, true))(
          inputs,
          this.config.GEMINI_API_KEY,
          this.config.ANALYSIS_MODEL || this.config.GEMINI_MODEL,
          abort.signal,
        ),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            abort.abort();
            reject(new ServiceError("ANALYSIS_TIMEOUT"));
          }, this.config.ANALYSIS_TIMEOUT_MS);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
      abort.abort();
      release();
    }
  }
  requestOcr(
    principal: string,
    idempotencyKey: string,
    metadata: unknown,
    files: Express.Multer.File[],
  ) {
    return this.jobs.create(principal, idempotencyKey, metadata, files);
  }
  getOcrJob(principal: string, jobId: string) {
    return this.jobs.read(jobId, principal, false);
  }
  getOcrResult(principal: string, jobId: string) {
    return this.jobs.read(jobId, principal, true);
  }
  requestPreReply(principal: string, input: unknown) {
    const body = preReplySchema.safeParse(input);
    if (!body.success)
      throw new BadRequestException("INVALID_ANALYSIS_REQUEST");
    return this.analysis.create(principal, "pre_reply", body.data);
  }
  requestPostReply(principal: string, input: unknown) {
    const body = postReplySchema.safeParse(input);
    if (!body.success)
      throw new BadRequestException("INVALID_ANALYSIS_REQUEST");
    return this.analysis.create(principal, "post_reply", body.data);
  }
  getAnalysisJob(principal: string, jobId: string) {
    return this.analysis.read(jobId, principal);
  }
}
