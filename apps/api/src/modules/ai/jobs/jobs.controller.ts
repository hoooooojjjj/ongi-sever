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
import {
  ApiKeyGuard,
  AuthRequest,
} from "../../../platform/common/api-key.guard";
import { JobsService } from "./jobs.service";
import { jobSchema, resultSchema } from "./jobs.schema";
@ApiTags("OCR 작업")
@ApiSecurity("apiKey")
@UseGuards(ApiKeyGuard)
@Controller("v1/ocr/jobs")
export class JobsController {
  constructor(@Inject(JobsService) private jobs: JobsService) {}
  @Post()
  @HttpCode(202)
  @ApiOperation({
    summary: "편지 OCR 작업 생성",
    description:
      "metadata의 pageIds[i]가 i번째 files에 대응합니다. 기본 예시는 사진 한 장입니다. 답장 등록은 documentType을 reply_letter로 바꾸세요. 완료된 jobId와 resultVersion을 분석 API에 사용합니다.",
  })
  @ApiConsumes("multipart/form-data")
  @ApiHeader({
    name: "Idempotency-Key",
    required: true,
    example: "swagger-letter-001",
    description:
      "새 편지/다른 사진에는 새 키를 입력하세요. 동일 요청과 키를 재사용하면 기존 작업을 반환합니다.",
  })
  @ApiBody({
    schema: {
      type: "object",
      required: ["metadata", "files"],
      properties: {
        metadata: {
          type: "string",
          example:
            '{"documentId":"letter-001","documentType":"incoming_letter","pageIds":["front"]}',
        },
        files: { type: "array", items: { type: "string", format: "binary" } },
      },
    },
  })
  @ApiResponse({
    status: 202,
    description: "영속 접수 완료 (아직 OCR 처리 중일 수 있음)",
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
    description: "동일 키의 다른 요청, 업로드 진행 중, 또는 삭제 중",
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
  @ApiOperation({ summary: "OCR 진행 상태 조회" })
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
    summary: "페이지별 OCR 결과 조회",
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
