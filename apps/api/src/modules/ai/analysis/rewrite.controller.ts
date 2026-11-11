import { taskSchema } from "./analysis.schema";
const REWRITE_RESULT_SCHEMA = taskSchema("rewrite").properties!.result;
import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Inject,
  Injectable,
  PayloadTooLargeException,
  Post,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiSecurity,
  ApiTags,
} from "@nestjs/swagger";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { CONFIG } from "../../../platform/common/tokens";
import { Config } from "../../../platform/config";
import { ServiceError } from "../../../platform/common/service-error";
import { ApiKeyGuard } from "../../../platform/common/api-key.guard";
import { AnalysisTestGate } from "./analysis-test-gate";
import { Transcript } from "./analysis.types";
import { judgeRewrite } from "./rewrite.analyzer";
const request = z
  .object({
    originalText: z.string().refine((s) => !!s.trim()),
    replyText: z.string().refine((s) => !!s.trim()),
  })
  .strict();
export function rewriteTranscripts(
  originalText: string,
  replyText: string,
): Transcript[] {
  return (["incoming", "reply"] as const).map((role, i) => ({
    ref: {
      role,
      ocrJobId: randomUUID(),
      resultVersion: 1,
      contentHash: "ephemeral",
    },
    pages: [
      {
        pageId: randomUUID(),
        position: 0,
        text: i === 0 ? originalText : replyText,
        quality: "unverified",
        warnings: [],
        uncertain: [],
      },
    ],
  }));
}
@Injectable()
export class RewriteTestService {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    @Inject(AnalysisTestGate) private readonly gate: AnalysisTestGate,
  ) {}
  async run(body: unknown) {
    const parsed = request.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException("INVALID_ANALYSIS_REQUEST");
    if (this.config.REWRITE_MODE !== "temporary")
      throw new ServiceError("GUIDELINE_NOT_CONFIGURED");
    if (
      Array.from(parsed.data.originalText).length +
        Array.from(parsed.data.replyText).length >
      20000
    )
      throw new PayloadTooLargeException("ANALYSIS_INPUT_LIMIT");
    const release = this.gate.acquire(),
      abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const judged = await Promise.race([
        judgeRewrite(
          rewriteTranscripts(parsed.data.originalText, parsed.data.replyText),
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
      release();
    }
  }
}
@ApiTags("편지 분석")
@ApiSecurity("apiKey")
@UseGuards(ApiKeyGuard)
@Controller("v1/analysis/rewrite")
export class RewriteTestController {
  constructor(
    @Inject(RewriteTestService) private readonly service: RewriteTestService,
  ) {}
  @Post("test")
  @HttpCode(200)
  @ApiOperation({
    summary: "원 사연·답장 재작성 검수 (임시 기준·저장 없음)",
    description:
      "연결된 원 사연과 답장 텍스트를 모두 전달합니다. DB 조회·관계 검증·결과 저장·대필을 하지 않습니다. REWRITE_MODE=temporary가 필요하며 Gemini 1회 유료 호출이 가능합니다. 통과 추천은 직원 승인·발송 확정이 아닙니다.",
  })
  @ApiBody({
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["originalText", "replyText"],
      properties: {
        originalText: {
          type: "string",
          example: "친구와 다퉈서 마음이 무거워요.",
        },
        replyText: {
          type: "string",
          example:
            "친구와 다투고 마음이 무거우셨겠어요. 괜찮다면 잠시 쉬며 마음을 돌봐도 좋겠습니다.",
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description:
      "임시 검수 결과·항목별 설명·양쪽 원문 근거. 저장하지 않습니다.",
    schema: {
      type: "object",
      properties: {
        requestId: { type: "string", format: "uuid" },
        testOnly: { type: "boolean", enum: [true] },
        persisted: { type: "boolean", enum: [false] },
        analyzer: { type: "object", additionalProperties: true },
        result: REWRITE_RESULT_SCHEMA,
      },
    },
  })
  @ApiResponse({
    status: 503,
    description: "미활성화·공유 처리 중·공급자/검증/시간 초과 오류",
  })
  run(@Body() body: unknown) {
    return this.service.run(body);
  }
}
