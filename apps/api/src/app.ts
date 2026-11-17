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
  return configureHttp(app, "full", undefined, c.MVP_ENABLED);
}
