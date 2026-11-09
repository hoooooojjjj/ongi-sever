import "reflect-metadata";
import { Controller, Get, Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DashboardModule } from "../modules/dashboard/dashboard.module";
import { configureHttp } from "./http-setup";
@Controller("health")
class DevelopmentHealth {
  @Get("live") live() {
    return { status: "ok", mode: "dashboard_development" };
  }
  @Get("ready") ready() {
    return {
      status: "ok",
      mode: "dashboard_development",
      externalServicesChecked: false,
    };
  }
}
export async function createDashboardDevApp(
  logger: false | undefined = undefined,
  dashboardDirectory?: string,
) {
  @Module({ imports: [DashboardModule], controllers: [DevelopmentHealth] })
  class DashboardDevModule {}
  const app = await NestFactory.create(DashboardDevModule, {
    logger,
    bodyParser: false,
  });
  return configureHttp(app, "dashboard", dashboardDirectory);
}
