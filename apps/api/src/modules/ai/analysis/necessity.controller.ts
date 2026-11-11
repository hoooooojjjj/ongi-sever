import {
  BadRequestException,
  HttpCode,
  Body,
  Controller,
  Inject,
  Injectable,
  PayloadTooLargeException,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiSecurity,
  ApiTags,
} from "@nestjs/swagger";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  ApiKeyGuard,
  AuthRequest,
} from "../../../platform/common/api-key.guard";
import { CONFIG } from "../../../platform/common/tokens";
import { Config } from "../../../platform/config";
import { ServiceError } from "../../../platform/common/service-error";
import { AnalysisService } from "./analysis.service";
import { Transcript } from "./analysis.types";
import { judgeNecessity } from "./necessity.analyzer";
const bodySchema = z.union([
  z.object({ text: z.string().refine((s) => !!s.trim()) }).strict(),
  z
    .object({ ocrJobId: z.uuid(), resultVersion: z.number().int().positive() })
    .strict(),
]);
@Injectable()
export class NecessityTestService {
  private busy = false;
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    @Inject(AnalysisService) private readonly analysis: AnalysisService,
  ) {}
  async run(principal: string, body: unknown) {
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException("INVALID_ANALYSIS_REQUEST");
    if (this.config.REPLY_NECESSITY_MODE !== "temporary")
      throw new ServiceError("GUIDELINE_NOT_CONFIGURED");
    if (this.busy) throw new ServiceError("ANALYSIS_BUSY");
    this.busy = true;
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
        const judged = await Promise.race([
          judgeNecessity(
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
        };
      } finally {
        if (timer) clearTimeout(timer);
        abort.abort();
      }
    } finally {
      this.busy = false;
    }
  }
}
@ApiTags("편지 분석")
@ApiSecurity("apiKey")
@UseGuards(ApiKeyGuard)
@Controller("v1/analysis/reply-necessity")
export class NecessityTestController {
  constructor(
    @Inject(NecessityTestService)
    private readonly service: NecessityTestService,
  ) {}
  @Post("test")
  @HttpCode(200)
  @ApiOperation({
    summary: "임시 가이드로 답장 필요성 테스트 (저장 없음)",
    description:
      "텍스트 또는 완료된 고민 편지 OCR 참조 중 하나만 입력합니다. 유료 Gemini를 1회 호출하며 자동 재시도·결과 저장·고위험 분석은 하지 않습니다. REPLY_NECESSITY_MODE=temporary 설정이 필요합니다.",
  })
  @ApiBody({
    schema: {
      oneOf: [
        {
          type: "object",
          additionalProperties: false,
          required: ["text"],
          properties: {
            text: {
              type: "string",
              example: "보내주신 답장 감사합니다. 항상 건강하세요.",
            },
          },
        },
        {
          type: "object",
          additionalProperties: false,
          required: ["ocrJobId", "resultVersion"],
          properties: {
            ocrJobId: { type: "string", format: "uuid" },
            resultVersion: { type: "integer", minimum: 1 },
          },
        },
      ],
    },
  })
  @ApiResponse({
    status: 200,
    schema: {
      type: "object",
      required: ["requestId", "testOnly", "persisted", "analyzer", "result"],
      properties: {
        requestId: { type: "string", format: "uuid" },
        testOnly: { type: "boolean", enum: [true] },
        persisted: { type: "boolean", enum: [false] },
        analyzer: {
          type: "object",
          required: [
            "analyzerVersion",
            "guidelineVersion",
            "guidelineHash",
            "promptVersion",
            "model",
            "clauseIds",
          ],
          properties: {
            analyzerVersion: { type: "string" },
            guidelineVersion: {
              type: "string",
              example: "temporary-reply-necessity-v1",
            },
            guidelineHash: { type: "string" },
            promptVersion: { type: "string" },
            model: { type: "string", nullable: true },
            clauseIds: { type: "array", items: { type: "string" } },
          },
        },
        result: {
          type: "object",
          required: ["recommendation", "summary", "confidence", "evidence"],
          properties: {
            recommendation: {
              type: "string",
              enum: ["reply_needed", "possibly_not_needed", "undetermined"],
            },
            summary: { type: "string" },
            confidence: { type: "number", nullable: true, enum: [null] },
            evidence: {
              type: "array",
              items: {
                type: "object",
                required: [
                  "source",
                  "pageId",
                  "start",
                  "end",
                  "quote",
                  "guidelineClauseId",
                ],
                properties: {
                  source: { type: "string", enum: ["incoming"] },
                  pageId: { type: "string", format: "uuid" },
                  start: { type: "integer", minimum: 0 },
                  end: { type: "integer", minimum: 1 },
                  quote: { type: "string" },
                  guidelineClauseId: { type: "string" },
                },
              },
            },
          },
        },
      },
    },
    description:
      "임시 추천·이유·원문 근거·버전. testOnly=true, persisted=false, confidence=null.",
  })
  @ApiResponse({
    status: 503,
    description: "미활성화·동시 처리 중·모델 거절/오류·시간 초과",
  })
  run(@Req() req: AuthRequest, @Body() body: unknown) {
    return this.service.run(req.principal, body);
  }
}
