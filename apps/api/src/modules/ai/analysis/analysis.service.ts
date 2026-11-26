import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { z } from "zod";
import { REPOSITORY } from "../../../platform/common/tokens";
import { Repository } from "../jobs/jobs.types";
import {
  ANALYSIS_REPOSITORY,
  ANALYZERS,
  AnalysisKind,
  AnalysisMode,
  AnalysisRepository,
  AnalyzerRegistry,
  InputRef,
  Transcript,
} from "./analysis.types";
import { analyzerSpec, hash, jobStatus } from "./analyzers";
const version = z.number().int().positive();
export const preReplySchema = z
  .object({ ocrJobId: z.uuid(), resultVersion: version })
  .strict();
export const postReplySchema = z
  .object({
    replyOcrJobId: z.uuid(),
    replyResultVersion: version,
    originalOcrJobId: z.uuid(),
    originalResultVersion: version,
  })
  .strict();
@Injectable()
export class AnalysisService {
  private readonly jobListeners = new Set<() => void>();
  constructor(
    @Inject(REPOSITORY) private readonly ocr: Repository,
    @Inject(ANALYSIS_REPOSITORY) private readonly repo: AnalysisRepository,
    @Inject(ANALYZERS) private readonly analyzers: AnalyzerRegistry,
  ) {}
  onJobCreated(listener: () => void) {
    this.jobListeners.add(listener);
    return () => {
      this.jobListeners.delete(listener);
    };
  }
  private notifyJobCreated() {
    for (const listener of this.jobListeners) listener();
  }
  async transcript(
    principal: string,
    ref: Omit<InputRef, "contentHash">,
    requireCompleted = true,
  ): Promise<Transcript> {
    const job = await this.ocr.get(ref.ocrJobId, principal);
    if (
      !job ||
      job.deleting ||
      !job.uploaded_at ||
      Date.parse(job.expires_at) <= Date.now()
    )
      throw new NotFoundException("OCR_JOB_NOT_FOUND");
    if (
      job.document_type !==
      (ref.role === "incoming" ? "incoming_letter" : "reply_letter")
    )
      throw new ConflictException("OCR_DOCUMENT_TYPE_MISMATCH");
    if (requireCompleted && job.result_version !== ref.resultVersion)
      throw new ConflictException("OCR_VERSION_MISMATCH");
    const pages = (await this.ocr.pages(job.id)).sort(
      (a, b) => a.position - b.position,
    );
    if (
      requireCompleted &&
      (job.status !== "completed" ||
        !pages.length ||
        pages.some((p) => p.status !== "completed" || !p.result))
    )
      throw new ConflictException("OCR_NOT_COMPLETED");
    const data = pages.map((p) => ({
      pageId: p.id,
      position: p.position,
      text: p.result?.text ?? "",
      quality: p.result?.quality ?? "unverified",
      warnings: p.result?.warnings ?? [],
      uncertain: p.result?.uncertain ?? [],
    }));
    return {
      ref: {
        ...ref,
        resultVersion: job.result_version,
        contentHash: hash({ status: job.status, pages: data }),
      },
      pages: data,
    };
  }
  async create(
    principal: string,
    mode: AnalysisMode,
    body: z.infer<typeof preReplySchema> | z.infer<typeof postReplySchema>,
  ) {
    const refs: Omit<InputRef, "contentHash">[] =
      "ocrJobId" in body
        ? [
            {
              role: "incoming",
              ocrJobId: body.ocrJobId,
              resultVersion: body.resultVersion,
            },
          ]
        : [
            {
              role: "incoming",
              ocrJobId: body.originalOcrJobId,
              resultVersion: body.originalResultVersion,
            },
            {
              role: "reply",
              ocrJobId: body.replyOcrJobId,
              resultVersion: body.replyResultVersion,
            },
          ];
    const inputs = await Promise.all(
      refs.map((ref) => this.transcript(principal, ref)),
    );
    const kinds: AnalysisKind[] =
      mode === "pre_reply" ? ["risk", "replyNecessity"] : ["rewrite"];
    const tasks = kinds.map((kind) => ({
      kind,
      spec: analyzerSpec(this.analyzers[kind]),
    }));
    const snapshots = inputs.map((i) => i.ref);
    const requestHash = hash({
      pipeline: "letter-analysis-v1",
      mode,
      inputs: snapshots,
      tasks,
    });
    const reserved = await this.repo.reserve(
      principal,
      mode,
      requestHash,
      snapshots,
      tasks,
    );
    if (reserved.errorCode) throw new ConflictException(reserved.errorCode);
    if (!reserved.reused) this.notifyJobCreated();
    return {
      ...(await this.read(reserved.id, principal)),
      reused: reserved.reused,
    };
  }
  async read(id: string, principal: string) {
    const job = await this.repo.get(id, principal);
    if (!job || Date.parse(job.expires_at) <= Date.now())
      throw new NotFoundException("ANALYSIS_JOB_NOT_FOUND");
    const current = await Promise.all(
      job.inputs.map((ref) => this.transcript(principal, ref, false)),
    );
    const isInputCurrent = current.every(
      (t, i) =>
        t.ref.resultVersion === job.inputs[i].resultVersion &&
        t.ref.contentHash === job.inputs[i].contentHash,
    );
    const tasks = await this.repo.tasks(id);
    return {
      analysisJobId: job.id,
      mode: job.mode,
      status: jobStatus(tasks),
      isCurrent:
        isInputCurrent &&
        tasks.every(
          (t) => hash(t.spec) === hash(analyzerSpec(this.analyzers[t.kind])),
        ),
      createdAt: job.created_at,
      expiresAt: job.expires_at,
      inputs: job.inputs,
      analyses: Object.fromEntries(
        tasks.map((t) => [
          t.kind,
          {
            status: t.status,
            result: t.result,
            reasonCode: t.reason_code,
            errorCode: t.error_code,
            attempts: t.attempts,
            analyzer: t.spec,
            startedAt: t.started_at,
            completedAt: t.completed_at,
          },
        ]),
      ),
    };
  }
}
