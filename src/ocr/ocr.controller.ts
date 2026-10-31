import {
  BadRequestException,
  Controller,
  HttpCode,
  Inject,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiSecurity,
  ApiTags,
} from "@nestjs/swagger";
import { ApiKeyGuard } from "../common/api-key.guard";
import { recognitionSchema } from "./ocr.schema";
import { OcrService } from "./ocr.service";

@ApiTags("OCR")
@ApiSecurity("apiKey")
@UseGuards(ApiKeyGuard)
@Controller("v1/ocr")
export class OcrController {
  constructor(@Inject(OcrService) private readonly ocr: OcrService) {}

  @Post("recognize")
  @HttpCode(200)
  @ApiOperation({
    summary:
      "Recognize one image without DB/storage; one billed attempt, no automatic retry",
  })
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      required: ["file"],
      properties: { file: { type: "string", format: "binary" } },
    },
  })
  @ApiResponse({
    status: 200,
    description: "Compact transcription result; not persisted",
    schema: recognitionSchema,
  })
  @ApiResponse({
    status: 400,
    description: "Missing file, corrupt image or unexpected fields",
  })
  @ApiResponse({ status: 401, description: "Missing/invalid server API key" })
  @ApiResponse({ status: 413, description: "File or pixel limit exceeded" })
  @ApiResponse({ status: 415, description: "JPEG/PNG only" })
  @ApiResponse({
    status: 503,
    description: "OCR busy or provider failure; stable sanitized code",
  })
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: 10485760, files: 1, fields: 0, parts: 1 },
    }),
  )
  async recognize(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException("FILE_REQUIRED");
    const { requestId, imageInfo, result } = await this.ocr.recognize(
      file.buffer,
    );
    return {
      requestId,
      text: result.text,
      provider: result.provider,
      providerVersion: result.providerVersion,
      promptVersion: result.promptVersion,
      quality: result.quality,
      warnings: result.warnings,
      uncertain: result.uncertain ?? [],
      imageInfo,
    };
  }
}
