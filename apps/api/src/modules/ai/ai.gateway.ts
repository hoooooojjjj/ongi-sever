import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { JobsService } from "./jobs/jobs.service";
import {
  AnalysisService,
  preReplySchema,
  postReplySchema,
} from "./analysis/analysis.service";

/** In-process integration boundary. principal must come from verified server-side identity. */
@Injectable()
export class AiGateway {
  constructor(
    @Inject(JobsService) private readonly jobs: JobsService,
    @Inject(AnalysisService) private readonly analysis: AnalysisService,
  ) {}
  requestOcr(
    principal: string,
    idempotencyKey: string,
    metadata: unknown,
    files: Express.Multer.File[],
  ) {
    return this.jobs.create(principal, idempotencyKey, metadata, files);
  }
  getOcrJob(principal: string, jobId: string) {
    return this.jobs.read(jobId, principal, false);
  }
  getOcrResult(principal: string, jobId: string) {
    return this.jobs.read(jobId, principal, true);
  }
  requestPreReply(principal: string, input: unknown) {
    const body = preReplySchema.safeParse(input);
    if (!body.success)
      throw new BadRequestException("INVALID_ANALYSIS_REQUEST");
    return this.analysis.create(principal, "pre_reply", body.data);
  }
  requestPostReply(principal: string, input: unknown) {
    const body = postReplySchema.safeParse(input);
    if (!body.success)
      throw new BadRequestException("INVALID_ANALYSIS_REQUEST");
    return this.analysis.create(principal, "post_reply", body.data);
  }
  getAnalysisJob(principal: string, jobId: string) {
    return this.analysis.read(jobId, principal);
  }
}
