import { DynamicModule, Module } from "@nestjs/common";
import { DashboardController } from "./dashboard.controller";
@Module({ controllers: [DashboardController] })
export class DashboardModule {
  /** Import one configured AI module, reusing its single public Gateway. */
  static withAi(ai: DynamicModule): DynamicModule {
    return { module: DashboardModule, imports: [ai], exports: [ai] };
  }
}
