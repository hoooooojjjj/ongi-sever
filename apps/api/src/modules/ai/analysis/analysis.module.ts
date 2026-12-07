import {
  RewriteTestController,
  RewriteTestService,
} from "./rewrite.controller";
import { AnalysisTestService } from "./analysis-test.service";
import { RiskTestController } from "./risk.controller";
import { AnalysisTestGate } from "./analysis-test-gate";
import { NecessityTestController } from "./necessity.controller";
import {
  BadRequestException,
  DynamicModule,
  MiddlewareConsumer,
  Module,
  NestModule,
  PayloadTooLargeException,
} from "@nestjs/common";
import { json, Request, Response, NextFunction } from "express";
import { Config } from "../../../platform/config";
import { ApiKeyGuard } from "../../../platform/common/api-key.guard";
import { CONFIG, REPOSITORY } from "../../../platform/common/tokens";
import { Repository } from "../jobs/jobs.types";
import {
  ANALYSIS_REPOSITORY,
  ANALYZERS,
  AnalysisRepository,
  AnalyzerRegistry,
} from "./analysis.types";
import { analyzerSpec } from "./analyzers";
import { AnalysisController } from "./analysis.controller";
import { AnalysisService } from "./analysis.service";
import { AnalysisWorker } from "./analysis.worker";
import { RiskRagService } from "../rag/risk-rag.service";
const parser = json({ limit: "16kb", strict: true });
function analysisJson(req: Request, res: Response, next: NextFunction) {
  parser(req, res, (error?: { status?: number }) =>
    next(
      error
        ? error.status === 413
          ? new PayloadTooLargeException("ANALYSIS_BODY_LIMIT")
          : new BadRequestException("INVALID_JSON")
        : undefined,
    ),
  );
}
@Module({})
export class AnalysisModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(analysisJson).forRoutes(AnalysisController);
    consumer
      .apply((req: Request, res: Response, next: NextFunction) =>
        json({ limit: "128kb", strict: true })(
          req,
          res,
          (error?: { status?: number }) =>
            next(
              error
                ? error.status === 413
                  ? new PayloadTooLargeException("ANALYSIS_BODY_LIMIT")
                  : new BadRequestException("INVALID_JSON")
                : undefined,
            ),
        ),
      )
      .forRoutes(
        NecessityTestController,
        RiskTestController,
        RewriteTestController,
      );
  }
  static register(
    config: Config,
    ocr: Repository,
    repo: AnalysisRepository,
    analyzers: AnalyzerRegistry = {},
    riskRag?: RiskRagService,
  ): DynamicModule {
    for (const analyzer of Object.values(analyzers)) analyzerSpec(analyzer);
    return {
      module: AnalysisModule,
      controllers: [
        AnalysisController,
        NecessityTestController,
        RiskTestController,
        RewriteTestController,
      ],
      providers: [
        { provide: CONFIG, useValue: config },
        { provide: REPOSITORY, useValue: ocr },
        { provide: ANALYSIS_REPOSITORY, useValue: repo },
        { provide: ANALYZERS, useValue: analyzers },
        ...(riskRag ? [{ provide: RiskRagService, useValue: riskRag }] : []),
        ApiKeyGuard,
        AnalysisService,
        AnalysisTestGate,
        RewriteTestService,
        AnalysisTestService,
        AnalysisWorker,
      ],
      exports: [
        AnalysisService,
        AnalysisWorker,
        ANALYSIS_REPOSITORY,
        AnalysisTestGate,
      ],
    };
  }
}
