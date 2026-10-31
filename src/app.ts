import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import helmet from "helmet";
import { Config } from "./config";
import {
  CONFIG,
  REPOSITORY,
  STORAGE,
  PROVIDER,
  Repository,
  Storage,
  OcrProvider,
} from "./types";
import { client, SupabaseRepository, SupabaseStorage } from "./supabase";
import { ClovaOcrProvider, MockOcrProvider } from "./providers";
import { ImageProcessor } from "./image";
import { JobsService } from "./jobs";
import { OcrWorker } from "./worker";
import { Maintenance } from "./maintenance";
import {
  ApiKeyGuard,
  SafeErrorFilter,
  OcrController,
  HealthController,
} from "./http";
export async function createApp(
  c: Config,
  override: {
    repo?: Repository;
    storage?: Storage;
    provider?: OcrProvider;
    logger?: false;
  } = {},
) {
  const db = client(c);
  @Module({
    providers: [
      { provide: CONFIG, useValue: c },
      {
        provide: REPOSITORY,
        useValue: override.repo ?? new SupabaseRepository(db, c),
      },
      {
        provide: STORAGE,
        useValue: override.storage ?? new SupabaseStorage(db, c),
      },
      {
        provide: PROVIDER,
        useValue:
          override.provider ??
          (c.OCR_PROVIDER === "mock"
            ? new MockOcrProvider()
            : new ClovaOcrProvider(c)),
      },
      ImageProcessor,
      JobsService,
      OcrWorker,
      Maintenance,
      ApiKeyGuard,
    ],
    controllers: [OcrController, HealthController],
  })
  class AppModule {}
  const app = await NestFactory.create(AppModule, {
    logger: override.logger === false ? false : ["error", "warn", "log"],
    bodyParser: false,
  });
  app.use(helmet());
  app.use((_req: any, res: any, next: any) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.useGlobalFilters(new SafeErrorFilter());
  const doc = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle("Ongi OCR API")
      .setDescription(
        "Human-reviewed transcription support. No AI analysis or automatic replies.",
      )
      .setVersion("1.0.0")
      .addApiKey({ type: "apiKey", in: "header", name: "X-API-Key" }, "apiKey")
      .build(),
  );
  SwaggerModule.setup("docs", app, doc, { jsonDocumentUrl: "openapi.json" });
  app.enableShutdownHooks();
  return { app, doc };
}
