import { Controller, Get, Inject } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { REPOSITORY, STORAGE } from "../common/tokens";
import { Repository, Storage } from "./jobs.types";
@ApiTags("Health")
@Controller("health")
export class HealthController {
  constructor(
    @Inject(REPOSITORY) private repo: Repository,
    @Inject(STORAGE) private storage: Storage,
  ) {}
  @Get("live") live() {
    return { status: "ok" };
  }
  @Get("ready") async ready() {
    await Promise.all([this.repo.ready(), this.storage.ready()]);
    return { status: "ready" };
  }
}
