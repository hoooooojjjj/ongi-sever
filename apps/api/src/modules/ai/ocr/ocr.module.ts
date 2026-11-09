import { DynamicModule, Module } from "@nestjs/common";
import { ApiKeyGuard } from "../../../platform/common/api-key.guard";
import { CONFIG, PROVIDER } from "../../../platform/common/tokens";
import { OcrConfig } from "./ocr.config";
import { OcrProvider } from "./ocr.types";
import { createOcrProvider } from "./providers/provider.factory";
import { ImageProcessor } from "./image.processor";
import { OcrController } from "./ocr.controller";
import { OcrService } from "./ocr.service";

@Module({})
export class OcrModule {
  static register(config: OcrConfig, provider?: OcrProvider): DynamicModule {
    return {
      module: OcrModule,
      controllers: [OcrController],
      providers: [
        { provide: CONFIG, useValue: config },
        { provide: PROVIDER, useValue: provider ?? createOcrProvider(config) },
        ImageProcessor,
        OcrService,
        ApiKeyGuard,
      ],
      exports: [CONFIG, ImageProcessor, OcrService, ApiKeyGuard],
    };
  }
}
