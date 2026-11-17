import { MvpModule } from "./mvp/module";
import { Config } from "../../platform/config";
import { DynamicModule, Module } from "@nestjs/common";
import { DashboardController } from "./dashboard.controller";
@Module({ controllers: [DashboardController] })
export class DashboardModule {
  /** Import one configured AI module, reusing its single public Gateway. */
  static withAi(ai: DynamicModule, c?: Config): DynamicModule {
    return {
      module: DashboardModule,
      imports: [ai, ...(c ? [MvpModule.register(ai, c)] : [])],
      exports: [ai],
    };
  }
}
