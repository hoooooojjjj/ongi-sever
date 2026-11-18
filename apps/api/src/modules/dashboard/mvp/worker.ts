import {
  Inject,
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
  ConflictException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { MvpDocument, MvpRun } from "@ongi/contracts";
import { AiGateway } from "../../ai/index";
import { Config } from "../../../platform/config";
import { CONFIG } from "../../../platform/common/tokens";
import { MvpService } from "./service";
import { UnitOfWork } from "./store";
import { hash, queue } from "./domain";
@Injectable()
export class MvpWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setTimeout>;
  private running?: Promise<void>;
  private stopping = false;
  private log = new Logger("MvpWorker");
  constructor(
    @Inject(CONFIG) private c: Config,
    @Inject(MvpService) private service: MvpService,
    @Inject(AiGateway) private ai: AiGateway,
  ) {}
  onModuleInit() {
    if (this.c.MVP_ENABLED && this.c.WORKER_ENABLED) this.schedule();
  }
  private schedule() {
    this.timer = setTimeout(() => {
      this.running = this.tick()
        .catch(() => this.log.warn("MVP_PROCESSING_UNAVAILABLE"))
        .finally(() => {
          if (!this.stopping) this.schedule();
        });
    }, this.c.POLL_MS);
  }
  async onModuleDestroy() {
    this.stopping = true;
    if (this.timer) clearTimeout(this.timer);
    await this.running;
  }
  async tick() {
    const rows = await this.service.store.load();
    // An interrupted AI call is ambiguous: require explicit retry rather than charge again.
    const expired = rows.runs.find(
      (r) =>
        r.data.status === "running" &&
        Date.parse(r.data.leaseUntil) < Date.now(),
    );
    if (expired) {
      try {
        await this.service.transaction((u) => {
          const run = u.get<MvpRun>("runs", expired.id)!;
          if (
            run.status !== "running" ||
            Date.parse(run.leaseUntil!) >= Date.now()
          )
            return;
          run.status = run.kind === "ocr" ? "queued" : "failed";
          run.error =
            run.kind === "ocr" ? undefined : "MVP_INTERRUPTED_REVIEW_REQUIRED";
          delete run.leaseToken;
          delete run.leaseUntil;
          u.put("runs", run);
          if (run.kind !== "ocr") this.attempt(u, run);
          this.project(u, run.documentId);
        });
      } catch (e) {
        if (!(e instanceof ConflictException)) throw e;
      }
      return;
    }
    const pending = rows.runs
      .filter((r) => r.data.status === "queued")
      .sort(
        (a, b) => (a.data.lastPolledAt ?? 0) - (b.data.lastPolledAt ?? 0),
      )[0];
    if (!pending) return;
    let claimed: MvpRun | undefined;
    try {
      claimed = await this.service.transaction((u) => {
        const run = u.get<MvpRun>("runs", pending.id)!;
        if (run.status !== "queued") return;
        run.status = "running";
        run.leaseToken = randomUUID();
        run.leaseUntil = new Date(
          Date.now() + this.c.LEASE_SECONDS * 1000,
        ).toISOString();
        run.attempt++;
        u.put("runs", run);
        return run;
      });
    } catch (e) {
      if (e instanceof ConflictException) return;
      throw e;
    }
    if (!claimed) return;
    const run = claimed;
    try {
      const current = await this.service.store.load();
      const d = current.documents.find((x) => x.id === run.documentId)!
        .data as MvpDocument;
      if (run.kind === "ocr") {
        let jobId = d.ocrJobId;
        if (!jobId) {
          const files = await Promise.all(
            d.pages.map(
              async (p) =>
                ({
                  buffer: await this.service.bucket.read(p.path!),
                  originalname: p.name,
                  mimetype: p.path!.endsWith("jpg")
                    ? "image/jpeg"
                    : "image/png",
                  fieldname: "files",
                }) as Express.Multer.File,
            ),
          );
          const accepted = await this.ai.requestOcr(
            "mvp-workspace",
            `mvp:${run.id}:${(run as any).generation ?? 1}`,
            {
              documentId: d.id,
              documentType: d.replyId ? "reply_letter" : "incoming_letter",
              pageIds: d.pages.map((p) => p.id),
            },
            files,
          );
          jobId = accepted.jobId;
          await this.finish(
            run,
            (u) => {
              const document = u.get<MvpDocument>("documents", d.id)!;
              document.ocrJobId = jobId;
              document.status = "processing";
              u.put("documents", document);
            },
            "queued",
          );
          return;
        }
        const result = await this.ai.getOcrResult("mvp-workspace", jobId);
        if (["queued", "processing"].includes(result.status)) {
          await this.finish(run, () => {}, "queued");
          return;
        }
        if (result.status !== "completed") {
          const errorCode = result.pages.find(
            (page) => page.errorCode,
          )?.errorCode;
          throw new Error(
            errorCode && /^[A-Z0-9_]+$/.test(errorCode)
              ? errorCode
              : "MVP_OCR_INCOMPLETE",
          );
        }
        await this.finish(
          run,
          (u) => {
            const document = u.get<MvpDocument>("documents", d.id)!;
            document.pages = document.pages.map((p, i) => {
              const value = result.pages[i]?.result;
              if (!value) throw new Error("MVP_OCR_INCOMPLETE");
              return {
                ...p,
                text: value.text,
                quality: value.quality,
                warnings: value.warnings,
                uncertain: value.uncertain ?? [],
              };
            });
            document.contentHash = hash(document.pages);
            document.status = "completed";
            (document as any).ocrSnapshot = result;
            if (document.letterId) {
              const letter = u.get("letters", document.letterId);
              if (letter && letter.documentId === document.id) {
                letter.keywords = [
                  ...new Set(
                    result.pages.flatMap((page) => page.result?.keywords ?? []),
                  ),
                ].slice(0, 5);
                u.put("letters", letter);
              }
            }
            u.put("documents", document);
            if (document.replyId) queue(u, document, "rewrite");
            else {
              queue(u, document, "risk");
              queue(u, document, "replyNecessity");
            }
          },
          "completed",
        );
      } else {
        const docs = [
          ...(run.originalDocumentId
            ? [
                current.documents.find((x) => x.id === run.originalDocumentId)
                  ?.data,
              ]
            : []),
          d,
        ] as MvpDocument[];
        if (docs.some((v) => !v || v.status !== "completed"))
          throw new Error("MVP_INPUT_NOT_READY");
        const output = await this.ai.analyzeSnapshot(
          run.kind,
          docs.map((document) => ({
            id: document.id,
            version: document.version,
            contentHash: document.contentHash!,
            role: document.replyId ? "reply" : "incoming",
            pages: document.pages.map((p, position) => ({
              pageId: p.id,
              position,
              text: p.text,
              quality: p.quality,
              warnings: p.warnings,
              uncertain: p.uncertain,
            })),
          })),
        );
        await this.finish(
          run,
          (u, live) => {
            live.output = output as unknown as MvpRun["output"];
            // Text intake bypasses OCR. Extract labels in the existing necessity call,
            // and never overwrite labels that staff or OCR already supplied.
            if (
              run.kind === "replyNecessity" &&
              d.letterId &&
              "keywords" in output
            ) {
              const letter = u.get("letters", d.letterId);
              if (letter?.documentId === d.id && !letter.keywords?.length) {
                letter.keywords = output.keywords;
                u.put("letters", letter);
              }
            }
          },
          "completed",
        );
      }
    } catch (error) {
      const code =
        error instanceof Error && /^[A-Z0-9_]+$/.test(error.message)
          ? error.message
          : "MVP_PROCESSING_FAILED";
      await this.finish(
        run,
        (u, live) => {
          if (code !== "ANALYSIS_BUSY") live.error = code;
          else live.attempt--;
          if (run.kind === "ocr" && code !== "ANALYSIS_BUSY") {
            const d = u.get<MvpDocument>("documents", run.documentId)!;
            d.status = "failed";
            u.put("documents", d);
          }
        },
        code === "ANALYSIS_BUSY"
          ? "queued"
          : code === "GUIDELINE_NOT_CONFIGURED"
            ? "blocked"
            : "failed",
      );
    }
  }
  private async finish(
    run: MvpRun,
    update: (u: UnitOfWork, live: MvpRun) => void,
    status: MvpRun["status"],
  ) {
    // A staff action may race with completion. Retry only the DB merge, never the AI call.
    for (let i = 0; i < 3; i++)
      try {
        await this.service.transaction((u) => {
          const live = u.get<MvpRun>("runs", run.id)!;
          if (live.status !== "running" || live.leaseToken !== run.leaseToken)
            return;
          update(u, live);
          live.status = status;
          (live as any).lastPolledAt = Date.now();
          delete live.leaseToken;
          delete live.leaseUntil;
          u.put("runs", live);
          if (["completed", "failed", "blocked"].includes(live.status))
            this.attempt(u, live);
          this.project(u, run.documentId);
        });
        return;
      } catch (e) {
        if (!(e instanceof ConflictException) || i === 2) throw e;
      }
  }
  private attempt(u: UnitOfWork, run: MvpRun) {
    u.put("run_attempts", {
      id: randomUUID(),
      runId: run.id,
      attempt: run.attempt,
      kind: run.kind,
      documentId: run.documentId,
      originalDocumentId: run.originalDocumentId,
      status: run.status,
      error: run.error ?? null,
      analyzer: run.output?.analyzer ?? null,
      configuredModel: this.c.ANALYSIS_MODEL ?? this.c.GEMINI_MODEL,
      at: new Date().toISOString(),
    });
  }
  private project(u: UnitOfWork, documentId: string) {
    const d = u.get<MvpDocument>("documents", documentId)!;
    const table = d.replyId ? "replies" : "letters",
      e = u.get(table, (d.replyId ?? d.letterId)!);
    if (!e || e.documentId !== documentId) return;
    const runs = u.list<MvpRun>("runs", (r) => r.documentId === documentId);
    const ai = runs.filter((r) => r.kind !== "ocr");
    e.text = d.pages.map((p) => p.text).join("\n\n");
    e.processing.ocrStatus =
      d.source === "temporary_text"
        ? "skipped"
        : d.status === "completed"
          ? "completed"
          : d.status === "failed"
            ? "failed"
            : d.status === "processing"
              ? "processing"
              : "pending";
    e.processing.aiStatus = ai.some((r) =>
      ["failed", "blocked"].includes(r.status),
    )
      ? "failed"
      : ai.length && ai.every((r) => r.status === "completed")
        ? "completed"
        : ai.some((r) => r.status === "running")
          ? "processing"
          : "pending";
    e.processing.error = runs.find((r) => r.error)?.error ?? "";
    e.processing.updatedAt = Date.now();
    const outputs = ai
      .filter((r) => r.status === "completed" && r.output)
      .map((r) => ({ kind: r.kind, ...r.output! }));
    if (d.replyId) {
      const result = outputs.find((r) => r.kind === "rewrite")?.result;
      if (result) {
        e.recommendation =
          result.recommendation === "pass_suggested"
            ? "pass"
            : result.recommendation === "rewrite_review"
              ? "rewrite"
              : "undetermined";
        e.confidence = result.confidence ?? null;
        e.issues = (result.checks ?? [])
          .filter(
            (c) => c.status === "needs_revision" || c.status === "unknown",
          )
          .map((c) => `${c.criterionId}: ${c.explanation ?? c.status}`);
        e.evidence = [...new Set(result.evidence.map((q) => String(q.quote)))];
      }
    } else {
      const risk = outputs.find((r) => r.kind === "risk")?.result,
        necessity = outputs.find((r) => r.kind === "replyNecessity")?.result;
      e.analysis = {
        confidence: risk?.confidence ?? null,
        necessity:
          necessity?.recommendation === "reply_needed"
            ? "needed"
            : necessity?.recommendation === "possibly_not_needed"
              ? "unnecessary"
              : "unknown",
        kind:
          risk?.recommendation === "priority_review"
            ? "risk"
            : necessity?.recommendation === "possibly_not_needed"
              ? "unnecessary"
              : risk?.recommendation === "no_signal_detected" &&
                  necessity?.recommendation === "reply_needed"
                ? "normal"
                : e.processing.aiStatus === "completed"
                  ? "undetermined"
                  : "awaiting",
        evidence: [
          ...new Set(
            outputs.flatMap((r) =>
              r.result.evidence.map((q) => String(q.quote)),
            ),
          ),
        ],
        riskSignals:
          risk?.recommendation === "priority_review" ? [risk.summary] : [],
      };
    }
    u.put(table, e);
  }
}
