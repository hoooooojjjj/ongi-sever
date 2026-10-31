import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import {
  ApiBody,
  ApiConsumes,
  ApiHeader,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiSecurity,
  ApiTags,
} from "@nestjs/swagger";
import { Response } from "express";
import { ApiKeyGuard, AuthRequest } from "../common/api-key.guard";
import { JobsService } from "./jobs.service";
import { jobSchema, resultSchema } from "./jobs.schema";
@ApiTags("OCR")
@ApiSecurity("apiKey")
@UseGuards(ApiKeyGuard)
@Controller("v1/ocr/jobs")
export class JobsController {
  constructor(@Inject(JobsService) private jobs: JobsService) {}
  @Post()
  @HttpCode(202)
  @ApiOperation({
    summary: "Persist a multi-page OCR job; pageIds[i] maps to files[i]",
  })
  @ApiConsumes("multipart/form-data")
  @ApiHeader({
    name: "Idempotency-Key",
    required: true,
    description: "1–128 printable ASCII characters, scoped to API principal",
  })
  @ApiBody({
    schema: {
      type: "object",
      required: ["metadata", "files"],
      properties: {
        metadata: {
          type: "string",
          example:
            '{"documentId":"letter-001","documentType":"incoming_letter","pageIds":["front","back"]}',
        },
        files: { type: "array", items: { type: "string", format: "binary" } },
      },
    },
  })
  @ApiResponse({
    status: 202,
    description: "Durably accepted",
    schema: {
      type: "object",
      required: ["jobId", "reused"],
      properties: {
        jobId: { type: "string", format: "uuid" },
        reused: { type: "boolean" },
      },
    },
  })
  @ApiResponse({
    status: 409,
    description:
      "Idempotency conflict, concurrent upload, or deletion in progress",
  })
  @ApiResponse({
    status: 400,
    description: "Invalid metadata or corrupt image",
  })
  @ApiResponse({ status: 401, description: "Missing/invalid server API key" })
  @ApiResponse({ status: 413, description: "File/page/pixel limits exceeded" })
  @ApiResponse({ status: 415, description: "JPEG/PNG only" })
  @ApiResponse({ status: 503, description: "Database or storage unavailable" })
  // Hard transport caps; configured smaller limits are also checked by JobsService.
  @UseInterceptors(
    FilesInterceptor("files", 20, {
      limits: {
        fileSize: 10485760,
        files: 20,
        fields: 1,
        fieldSize: 16384,
        parts: 21,
      },
    }),
  )
  async create(
    @Req() req: AuthRequest,
    @Headers("idempotency-key") key: string,
    @Body() body: any,
    @UploadedFiles() files: Express.Multer.File[],
    @Res({ passthrough: true }) res: Response,
  ) {
    let metadata;
    try {
      if (Object.keys(body ?? {}).some((k) => k !== "metadata"))
        throw new Error();
      metadata = JSON.parse(body.metadata);
    } catch {
      throw new BadRequestException("INVALID_METADATA");
    }
    const result = await this.jobs.create(req.principal, key, metadata, files);
    res.setHeader("Location", `/v1/ocr/jobs/${result.jobId}`);
    res.setHeader("Retry-After", "2");
    return result;
  }
  @Get(":jobId")
  @ApiParam({ name: "jobId", format: "uuid" })
  @ApiOperation({ summary: "Get processing status and ordered page summaries" })
  @ApiResponse({ status: 200, description: "Job status", schema: jobSchema })
  @ApiResponse({
    status: 404,
    description: "Absent, expired, or owned by another principal",
  })
  read(
    @Param("jobId", new ParseUUIDPipe()) id: string,
    @Req() req: AuthRequest,
  ) {
    return this.jobs.read(id, req.principal, false);
  }
  @Get(":jobId/result")
  @ApiOperation({
    summary: "Get versioned OCR results (also returns pending/partial states)",
  })
  @ApiResponse({
    status: 200,
    description: "Ordered pages with nullable results",
    schema: resultSchema,
  })
  result(
    @Param("jobId", new ParseUUIDPipe()) id: string,
    @Req() req: AuthRequest,
  ) {
    return this.jobs.read(id, req.principal, true);
  }
}
