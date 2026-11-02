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
import { ApiKeyGuard, AuthRequest } from "../common/api-key.guard";
import {
  AnalysisService,
  preReplySchema,
  postReplySchema,
} from "./analysis.service";
import {
  analysisJobSchema,
  preRequestSchema,
  postRequestSchema,
} from "./analysis.schema";
@ApiTags("Analysis")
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
    summary:
      "Submit independent risk and reply-necessity analyses; unconfigured guides are blocked",
  })
  @ApiBody({ schema: preRequestSchema })
  @ApiResponse({
    status: 202,
    description: "Durably accepted or reused",
    schema: analysisJobSchema,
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
    summary:
      "Submit rewrite review for a reply and original transcript version",
  })
  @ApiBody({ schema: postRequestSchema })
  @ApiResponse({
    status: 202,
    description: "Durably accepted or reused",
    schema: analysisJobSchema,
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
  @ApiParam({ name: "analysisJobId", format: "uuid" })
  @ApiResponse({
    status: 200,
    description: "Per-analysis results with freshness metadata",
    schema: analysisJobSchema,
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
