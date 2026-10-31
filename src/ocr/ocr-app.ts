import "reflect-metadata";
import { Controller, Get, Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { configureHttp } from "../http-setup";
import { OcrConfig } from "./ocr.config";
import { OcrModule } from "./ocr.module";
import { OcrProvider } from "./ocr.types";
@ApiTags("Health")
@Controller("health")
class OcrHealthController {
  @Get("live") live() {
    return { status: "ok", mode: "ocr_only" };
  }
  @Get("ready")
  @ApiOperation({
    summary:
      "OCR-only configuration is loaded; no DB/storage/provider network probe",
  })
  ready() {
    return { status: "ok", mode: "ocr_only" };
  }
}
export async function createOcrApp(
  config: OcrConfig,
  override: { provider?: OcrProvider; logger?: false } = {},
) {
  @Module({
    imports: [OcrModule.register(config, override.provider)],
    controllers: [OcrHealthController],
  })
  class OcrAppModule {}
  const app = await NestFactory.create(OcrAppModule, {
    logger: override.logger === false ? false : ["error", "warn", "log"],
    bodyParser: false,
  });
  return configureHttp(app);
}
