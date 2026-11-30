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
import { ApiKeyGuard } from "../../../platform/common/api-key.guard";
import { recognitionSchema } from "./ocr.schema";
import { OcrService } from "./ocr.service";

@ApiTags("OCR 단일 테스트")
@ApiSecurity("apiKey")
@UseGuards(ApiKeyGuard)
@Controller("v1/ocr")
export class OcrController {
  constructor(@Inject(OcrService) private readonly ocr: OcrService) {}

  @Post("recognize")
  @HttpCode(200)
  @ApiOperation({
    summary: "사진 한 장에서 텍스트 추출",
    description:
      "JPEG/PNG 한 장을 file 필드로 선택합니다. DB에 저장하지 않으며 자동 재시도하지 않습니다. 반환된 requestId는 분석 API의 ocrJobId로 사용할 수 없습니다.",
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
    description: "최종 전사문과 품질 정보 (저장하지 않음)",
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
      keywords: result.keywords ?? [],
      senderAddress: result.senderAddress ?? null,
      senderPostalCode: result.senderPostalCode ?? null,
      quality: result.quality,
      warnings: result.warnings,
      uncertain: result.uncertain ?? [],
      imageInfo,
    };
  }
}
