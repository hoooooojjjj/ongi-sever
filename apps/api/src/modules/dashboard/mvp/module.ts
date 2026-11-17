import {
  DynamicModule,
  Module,
  MiddlewareConsumer,
  NestModule,
  RequestMethod,
  BadRequestException,
  PayloadTooLargeException,
} from "@nestjs/common";
import { json, Request, Response, NextFunction } from "express";

import { Config } from "../../../platform/config";
import { CONFIG } from "../../../platform/common/tokens";
import { SupabaseMvpStore, Store } from "./store";
import { MvpService, MVP_STORE, MVP_BUCKET, Bucket } from "./service";
import { SupabaseMvpBucket } from "./bucket";
import { MvpController } from "./controller";
import { MvpWorker } from "./worker";
@Module({})
export class MvpModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply((req: Request, res: Response, next: NextFunction) =>
        json({ limit: "128kb", strict: true })(
          req,
          res,
          (error?: { status?: number }) =>
            next(
              error
                ? error.status === 413
                  ? new PayloadTooLargeException("MVP_BODY_LIMIT")
                  : new BadRequestException("INVALID_JSON")
                : undefined,
            ),
        ),
      )
      .forRoutes({
        path: "v1/dashboard/mvp/commands/:command",
        method: RequestMethod.POST,
      });
  }
  static register(
    ai: DynamicModule,
    c: Config,
    overrides?: { store: Store; bucket: Bucket },
  ): DynamicModule {
    const store =
      overrides?.store ??
      new SupabaseMvpStore(c.SUPABASE_URL, c.SUPABASE_SERVICE_ROLE_KEY);
    const bucket =
      overrides?.bucket ??
      new SupabaseMvpBucket(
        (store as SupabaseMvpStore).db,
        c.MVP_STORAGE_BUCKET,
      );
    return {
      module: MvpModule,
      imports: [ai],
      controllers: [MvpController],
      providers: [
        { provide: CONFIG, useValue: c },
        { provide: MVP_STORE, useValue: store },
        { provide: MVP_BUCKET, useValue: bucket },
        MvpService,
        MvpWorker,
      ],
    };
  }
}
