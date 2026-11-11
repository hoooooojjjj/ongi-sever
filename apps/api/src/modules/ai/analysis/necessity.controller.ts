import {
  Body,
  Controller,
  HttpCode,
  Inject,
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
import {
  ApiKeyGuard,
  AuthRequest,
} from "../../../platform/common/api-key.guard";
import { AnalysisTestService } from "./analysis-test.service";
@ApiTags("편지 분석")
@ApiSecurity("apiKey")
@UseGuards(ApiKeyGuard)
@Controller("v1/analysis/reply-necessity")
export class NecessityTestController {
  constructor(
    @Inject(AnalysisTestService)
    private readonly service: AnalysisTestService,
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
