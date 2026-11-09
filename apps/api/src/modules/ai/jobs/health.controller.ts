import {
  ANALYSIS_REPOSITORY,
  AnalysisRepository,
} from "../analysis/analysis.types";
import { Controller, Get, Inject } from "@nestjs/common";
import { ApiTags, ApiOperation } from "@nestjs/swagger";
import { REPOSITORY, STORAGE } from "../../../platform/common/tokens";
import { Repository, Storage } from "./jobs.types";
@ApiTags("상태 확인")
@Controller("health")
export class HealthController {
  constructor(
    @Inject(REPOSITORY) private repo: Repository,
    @Inject(STORAGE) private storage: Storage,
    @Inject(ANALYSIS_REPOSITORY) private analysis: AnalysisRepository,
  ) {}
  @Get("live")
  @ApiOperation({ summary: "프로세스 상태 확인" })
  live() {
    return { status: "ok" };
  }
  @Get("ready")
  @ApiOperation({ summary: "DB·Private 버킷·분석 테이블 준비 상태 확인" })
  async ready() {
    await Promise.all([
      this.repo.ready(),
      this.storage.ready(),
      this.analysis.ready(),
    ]);
    return { status: "ready" };
  }
}
