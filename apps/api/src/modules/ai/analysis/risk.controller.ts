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
@Controller("v1/analysis/risk")
export class RiskTestController {
  constructor(
    @Inject(AnalysisTestService)
    private readonly service: AnalysisTestService,
  ) {}
  @Post("test")
  @HttpCode(200)
  @ApiOperation({
    summary: "임시 가이드로 고위험 검토 테스트 (저장 없음)",
    description:
      "텍스트 또는 완료된 고민 편지 OCR 참조 중 하나만 입력합니다. 유료 Gemini를 1회 호출하며 자동 재시도·결과 저장·업무 확정은 하지 않습니다. RISK_MODE=temporary 설정이 필요합니다. 의료 진단·안전 보장·긴급 대응이 아니며 no_signal_detected는 안전 판정이 아닙니다.",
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
              example:
                "요즘 사람들과 연락을 끊고 일상생활을 이어가기 어려울 정도로 힘듭니다.",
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
              example: "ongi-risk-v2",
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
              enum: ["priority_review", "no_signal_detected", "undetermined"],
            },
            riskTier: {
              type: "string",
              enum: ["immediate_crisis", "mental_health_review", "none"],
            },
            checklist: {
              type: "object",
              properties: {
                suicidalThought: {
                  type: "string",
                  enum: ["detected", "unclear", "none"],
                },
                suicidalIntent: {
                  type: "string",
                  enum: ["detected", "unclear", "none"],
                },
                specificPlan: {
                  type: "string",
                  enum: ["detected", "unclear", "none"],
                },
                pastHistory: {
                  type: "string",
                  enum: ["detected", "unclear", "none"],
                },
                depressionHopelessness: {
                  type: "string",
                  enum: ["detected", "unclear", "none"],
                },
                socialIsolation: {
                  type: "string",
                  enum: ["detected", "unclear", "none"],
                },
                mentalHealthProblem: {
                  type: "string",
                  enum: ["detected", "unclear", "none"],
                },
                protectiveFactors: {
                  type: "string",
                  enum: ["present", "limited", "none"],
                },
                harmToOthers: {
                  type: "string",
                  enum: ["detected", "unclear", "none"],
                },
              },
            },
            summary: { type: "string" },
            confidence: { type: "number", nullable: true, example: 82 },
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
    return this.service.run(req.principal, body, "risk");
  }
}
