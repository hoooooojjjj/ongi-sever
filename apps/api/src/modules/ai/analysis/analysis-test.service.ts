import {
  BadRequestException,
  Inject,
  Injectable,
  Optional,
  PayloadTooLargeException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { CONFIG } from "../../../platform/common/tokens";
import { Config } from "../../../platform/config";
import { ServiceError } from "../../../platform/common/service-error";
import { AnalysisService } from "./analysis.service";
import { Transcript } from "./analysis.types";
import { judgeNecessity } from "./necessity.analyzer";
import { judgeRisk } from "./risk.analyzer";
import { AnalysisTestGate } from "./analysis-test-gate";
import { RiskRagService } from "../rag/risk-rag.service";
export const bodySchema = z.union([
  z.object({ text: z.string().refine((s) => !!s.trim()) }).strict(),
  z
    .object({ ocrJobId: z.uuid(), resultVersion: z.number().int().positive() })
    .strict(),
]);
@Injectable()
export class AnalysisTestService {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    @Inject(AnalysisService) private readonly analysis: AnalysisService,
    @Inject(AnalysisTestGate)
    private readonly gate: AnalysisTestGate = new AnalysisTestGate(),
    @Optional()
    @Inject(RiskRagService)
    private readonly riskRag?: RiskRagService,
  ) {}
  async run(
    principal: string,
    body: unknown,
    kind: "risk" | "replyNecessity" = "replyNecessity",
  ) {
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException("INVALID_ANALYSIS_REQUEST");
    if (
      (kind === "risk"
        ? this.config.RISK_MODE
        : this.config.REPLY_NECESSITY_MODE) !== "temporary"
    )
      throw new ServiceError("GUIDELINE_NOT_CONFIGURED");
    const release = this.gate.acquire();
    try {
      const b = parsed.data;
      const transcript: Transcript =
        "text" in b
          ? {
              ref: {
                role: "incoming",
                ocrJobId: randomUUID(),
                resultVersion: 1,
                contentHash: "ephemeral",
              },
              pages: [
                {
                  pageId: randomUUID(),
                  position: 0,
                  text: b.text,
                  quality: "unverified",
                  warnings: [],
                  uncertain: [],
                },
              ],
            }
          : await this.analysis.transcript(principal, {
              role: "incoming",
              ocrJobId: b.ocrJobId,
              resultVersion: b.resultVersion,
            });
      if (
        transcript.pages.reduce((n, p) => n + Array.from(p.text).length, 0) >
        20000
      )
        throw new PayloadTooLargeException("ANALYSIS_INPUT_LIMIT");
      const abort = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const ragReferences =
          kind === "risk" && this.riskRag
            ? await this.riskRag.retrieve([transcript])
            : [];
        const judged = await Promise.race([
          (kind === "risk"
            ? (
                inputs: Transcript[],
                key: string,
                model: string,
                signal: AbortSignal,
              ) =>
                judgeRisk(inputs, key, model, signal, undefined, ragReferences)
            : judgeNecessity)(
            [transcript],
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
        return {
          requestId: randomUUID(),
          testOnly: true,
          persisted: false,
          ...judged,
          result: {
            ...judged.result,
            confidence: judged.result.confidence ?? null,
          },
        };
      } finally {
        if (timer) clearTimeout(timer);
        abort.abort();
      }
    } finally {
      release();
    }
  }
}
