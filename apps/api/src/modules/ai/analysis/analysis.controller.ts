import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiSecurity,
  ApiTags,
} from "@nestjs/swagger";
import { Response } from "express";
import {
  ApiKeyGuard,
  AuthRequest,
} from "../../../platform/common/api-key.guard";
import {
  AnalysisService,
  preReplySchema,
  postReplySchema,
} from "./analysis.service";
import {
  analysisJobSchema,
  blockedExample,
  preRequestSchema,
  postRequestSchema,
} from "./analysis.schema";
@ApiTags("편지 분석")
@ApiSecurity("apiKey")
@ApiResponse({ status: 401, description: "Missing/invalid server API key" })
@ApiResponse({ status: 503, description: "Database temporarily unavailable" })
@UseGuards(ApiKeyGuard)
@Controller("v1/analysis")
export class AnalysisController {
  constructor(
    @Inject(AnalysisService) private readonly service: AnalysisService,
  ) {}
  @Post("pre-reply")
  @HttpCode(202)
  @ApiOperation({
    summary: "답장 전 분석 접수",
    description:
      "완료된 고민 편지 OCR을 참조합니다. 고위험 신호(risk)와 답장 필요성(replyNecessity)은 각각 독립된 결과를 반환합니다. 가이드 미등록 시 두 결과 모두 blocked입니다. 예시 UUID를 실제 OCR 작업 ID로 교체하세요.",
  })
  @ApiBody({ schema: preRequestSchema })
  @ApiResponse({
    status: 202,
    description: "분석 접수 또는 기존 작업 재사용",
    content: {
      "application/json": {
        schema: analysisJobSchema,
        examples: {
          guideMissing: {
            summary: "현재 가이드 미등록 상태",
            value: blockedExample("pre_reply"),
          },
        },
      },
    },
    headers: {
      Location: { description: "결과 조회 경로", schema: { type: "string" } },
      "Retry-After": {
        description: "실행/대기 작업이 있을 때만 반환",
        schema: { type: "string", example: "2" },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: "Invalid JSON or unexpected/missing fields",
  })
  @ApiResponse({
    status: 404,
    description: "OCR input absent, expired or inaccessible",
  })
  @ApiResponse({ status: 409, description: "OCR type/version/status mismatch" })
  pre(
    @Req() req: AuthRequest,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const parsed = preReplySchema.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException("INVALID_ANALYSIS_REQUEST");
    return this.accept(req.principal, "pre_reply", parsed.data, res);
  }
  @Post("post-reply")
  @HttpCode(202)
  @ApiOperation({
    summary: "답장 후 재작성 검수 접수",
    description:
      "완료된 답장과 원 사연 OCR의 ID·버전을 입력합니다. 현재 rewrite 가이드는 미등록이므로 blocked를 반환합니다. 통과·반려를 자동 확정하지 않습니다. 예시 UUID를 실제 작업 ID로 교체하세요.",
  })
  @ApiBody({ schema: postRequestSchema })
  @ApiResponse({
    status: 202,
    description: "재작성 검수 접수 또는 기존 작업 재사용",
    content: {
      "application/json": {
        schema: analysisJobSchema,
        examples: {
          guideMissing: {
            summary: "현재 가이드 미등록 상태",
            value: blockedExample("post_reply"),
          },
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: "Invalid JSON or unexpected/missing fields",
  })
  @ApiResponse({
    status: 404,
    description: "OCR input absent, expired or inaccessible",
  })
  @ApiResponse({ status: 409, description: "OCR type/version/status mismatch" })
  post(
    @Req() req: AuthRequest,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const parsed = postReplySchema.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException("INVALID_ANALYSIS_REQUEST");
    return this.accept(req.principal, "post_reply", parsed.data, res);
  }
  private async accept(
    principal: string,
    mode: "pre_reply" | "post_reply",
    body: Parameters<AnalysisService["create"]>[2],
    res: Response,
  ) {
    const result = await this.service.create(principal, mode, body);
    res.setHeader("Location", `/v1/analysis/jobs/${result.analysisJobId}`);
    if (["queued", "running"].includes(result.status))
      res.setHeader("Retry-After", "2");
    return result;
  }
  @Get("jobs/:analysisJobId")
  @ApiOperation({
    summary: "분석별 진행 상태와 결과 조회",
    description:
      "접수 응답의 analysisJobId를 입력하세요. isCurrent=false이면 입력 또는 분석 기준이 바뀐 과거 결과입니다.",
  })
  @ApiParam({
    name: "analysisJobId",
    format: "uuid",
    example: "33333333-3333-4333-8333-333333333333",
    description: "분석 접수 응답의 analysisJobId",
  })
  @ApiResponse({
    status: 200,
    description: "분석별 상태·결과·최신 여부",
    content: {
      "application/json": {
        schema: analysisJobSchema,
        examples: {
          pre: {
            summary: "답장 전 분석 — 가이드 미등록",
            value: blockedExample("pre_reply", false),
          },
          post: {
            summary: "답장 후 검수 — 가이드 미등록",
            value: blockedExample("post_reply", false),
          },
        },
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: "Analysis or OCR source absent, expired or inaccessible",
  })
  read(
    @Req() req: AuthRequest,
    @Param("analysisJobId", new ParseUUIDPipe()) id: string,
  ) {
    return this.service.read(id, req.principal);
  }
}
