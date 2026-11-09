import { AnalysisModule } from "./analysis/analysis.module";
import { SupabaseAnalysisRepository } from "./analysis/analysis.repository";
import {
  AnalysisRepository,
  AnalyzerRegistry,
} from "./analysis/analysis.types";
import { DynamicModule, Module } from "@nestjs/common";
import { Config } from "../../platform/config";
import { REPOSITORY, STORAGE } from "../../platform/common/tokens";
import { Repository, Storage } from "./jobs/jobs.types";
import { OcrProvider } from "./ocr/ocr.types";
import { client, SupabaseRepository, SupabaseStorage } from "./supabase";
import { OcrModule } from "./ocr/ocr.module";
import { JobsService } from "./jobs/jobs.service";
import { OcrWorker } from "./jobs/jobs.worker";
import { Maintenance } from "./jobs/maintenance.service";
import { JobsController } from "./jobs/jobs.controller";
import { HealthController } from "./jobs/health.controller";
import { AiGateway } from "./ai.gateway";

export interface AiOverrides {
  repo?: Repository;
  storage?: Storage;
  provider?: OcrProvider;
  logger?: false;
  analysisRepo?: AnalysisRepository;
  analyzers?: AnalyzerRegistry;
}
@Module({})
export class AiModule {
  static register(c: Config, override: AiOverrides = {}): DynamicModule {
    const db = client(c);
    const repo = override.repo ?? new SupabaseRepository(db, c);
    return {
      module: AiModule,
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
        AiGateway,
      ],
      controllers: [JobsController, HealthController],

      exports: [AiGateway],
    };
  }
}
