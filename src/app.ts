import "reflect-metadata";
import { AnalysisModule } from "./analysis/analysis.module";
import { SupabaseAnalysisRepository } from "./analysis/analysis.repository";
import {
  AnalysisRepository,
  AnalyzerRegistry,
} from "./analysis/analysis.types";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { Config } from "./config";
import { REPOSITORY, STORAGE } from "./common/tokens";
import { Repository, Storage } from "./jobs/jobs.types";
import { OcrProvider } from "./ocr/ocr.types";
import { client, SupabaseRepository, SupabaseStorage } from "./supabase";
import { OcrModule } from "./ocr/ocr.module";
import { JobsService } from "./jobs/jobs.service";
import { OcrWorker } from "./jobs/jobs.worker";
import { Maintenance } from "./jobs/maintenance.service";
import { JobsController } from "./jobs/jobs.controller";
import { HealthController } from "./jobs/health.controller";
import { configureHttp } from "./http-setup";
export async function createApp(
  c: Config,
  override: {
    repo?: Repository;
    storage?: Storage;
    provider?: OcrProvider;
    logger?: false;
    analysisRepo?: AnalysisRepository;
    analyzers?: AnalyzerRegistry;
  } = {},
) {
  const db = client(c);
  const repo = override.repo ?? new SupabaseRepository(db, c);
  @Module({
    imports: [
      OcrModule.register(c, override.provider),
      AnalysisModule.register(
        c,
        repo,
        override.analysisRepo ?? new SupabaseAnalysisRepository(db),
        override.analyzers,
      ),
    ],
    providers: [
      {
        provide: REPOSITORY,
        useValue: repo,
      },
      {
        provide: STORAGE,
        useValue: override.storage ?? new SupabaseStorage(db, c),
      },
      JobsService,
      OcrWorker,
      Maintenance,
    ],
    controllers: [JobsController, HealthController],
  })
  class AppModule {}
  const app = await NestFactory.create(AppModule, {
    logger: override.logger === false ? false : ["error", "warn", "log"],
    bodyParser: false,
  });
  return configureHttp(app);
}
