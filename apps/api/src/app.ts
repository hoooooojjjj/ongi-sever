import { HealthController } from "./modules/ai/jobs/health.controller";
import { MvpService } from "./modules/dashboard/mvp/service";
import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { Config } from "./platform/config";
import { configureHttp } from "./platform/http-setup";
import { AiModule, AiOverrides } from "./modules/ai";
import { DashboardModule } from "./modules/dashboard/dashboard.module";
export async function createApp(c: Config, override: AiOverrides = {}) {
  @Module({
    imports: [DashboardModule.withAi(AiModule.register(c, override), c)],
  })
  class AppModule {}
  const app = await NestFactory.create(AppModule, {
    logger: override.logger === false ? false : ["error", "warn", "log"],
    bodyParser: false,
  });
  if (c.MVP_ENABLED)
    app
      .get(HealthController)
      .setAdditionalReadiness(() => app.get(MvpService).ready());
  return configureHttp(
    app,
    "full",
    undefined,
    c.MVP_ENABLED,
    c.CORS_ALLOWED_ORIGINS,
  );
}
