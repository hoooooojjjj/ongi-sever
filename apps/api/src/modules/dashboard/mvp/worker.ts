import {
  Inject,
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
  ConflictException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { MvpDocument, MvpRun, RagReference } from "@ongi/contracts";
import { AiGateway, normalizeLetterCategories } from "../../ai/index";
import { Config } from "../../../platform/config";
import { CONFIG } from "../../../platform/common/tokens";
import { MvpService } from "./service";
import { UnitOfWork } from "./store";
import { hash, queue } from "./domain";
import {
  buildLetterDisplayIndex,
  extractAddressFromOcrPages,
} from "./display-index";
const AUTO_RETRY_OCR_CODES = new Set([
  "GEMINI_INVALID_OUTPUT",
  "GEMINI_TRUNCATED",
  "GEMINI_RATE_OR_QUOTA",
  "MVP_OCR_INCOMPLETE",
  "PROVIDER_BAD_RESPONSE",
  "PROVIDER_UNAVAILABLE",
  "PROVIDER_RATE_LIMIT",
]);

const AUTO_RETRY_ANALYSIS_CODES = new Set([
  "ANALYSIS_INVALID_OUTPUT",
  "ANALYSIS_INVALID_EVIDENCE",
  "ANALYSIS_EVIDENCE_SEGMENT_UNKNOWN",
  "ANALYSIS_BLOCKED_OR_TRUNCATED",
  "ANALYSIS_PROVIDER_ERROR",
  "ANALYSIS_RATE_OR_QUOTA",
  "ANALYSIS_NETWORK",
]);

const MAX_AUTO_RETRIES = 1;

@Injectable()
export class MvpWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setTimeout>;
  private running?: Promise<void>;
  private stopping = false;
  private idleStreak = 0;
  private wokeDuringRun = false;
  private unsubWork?: () => void;
  private readonly lastChecked = new Map<string, number>();
  private log = new Logger("MvpWorker");
  constructor(
    @Inject(CONFIG) private c: Config,
    @Inject(MvpService) private service: MvpService,
    @Inject(AiGateway) private ai: AiGateway,
  ) {}
  onModuleInit() {
    if (this.c.MVP_ENABLED && this.c.WORKER_ENABLED) {
      this.unsubWork = this.service.onWorkQueued(() => this.wake());
      this.schedule(this.c.POLL_MS);
    }
  }
  private backoffMs() {
    this.idleStreak = Math.min(this.idleStreak + 1, 4);
    const base = Math.min(
      30000,
      this.c.POLL_MS * 15,
      this.c.POLL_MS * 2 ** this.idleStreak,
    );
    const jitter = Math.floor(Math.random() * Math.min(1000, this.c.POLL_MS));
    return Math.min(30000, base + jitter);
  }
  wake() {
    if (this.stopping) return;
    this.idleStreak = 0;
    if (this.running) {
      this.wokeDuringRun = true;
      return;
    }
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
      this.schedule(0);
    }
  }
  private schedule(ms = this.c.POLL_MS) {
    if (this.stopping) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.wokeDuringRun = false;
      let nextMs = this.c.POLL_MS;
      this.running = this.tick()
        .then((worked) => {
          if (worked || this.wokeDuringRun) {
            this.idleStreak = 0;
            nextMs = this.wokeDuringRun ? 0 : this.c.POLL_MS;
          } else {
            nextMs = this.backoffMs();
          }
        })
        .catch(() => {
          this.log.warn("MVP_PROCESSING_UNAVAILABLE");
          nextMs = this.backoffMs();
        })
        .finally(() => {
          this.running = undefined;
          if (!this.stopping) this.schedule(nextMs);
        });
    }, ms);
  }
  async onModuleDestroy() {
    this.stopping = true;
    this.unsubWork?.();
    if (this.timer) clearTimeout(this.timer);
    await this.running;
  }
  async tick(): Promise<boolean> {
    if (
      this.service.store.expiredDiscards &&
      this.service.store.purgeExpiredDiscard
    ) {
      const expired = await this.service.store.expiredDiscards();
      if (expired.length) {
        const candidate = expired[0];
        for (const path of candidate.paths)
          await this.service.bucket.remove(path);
        await this.service.store.purgeExpiredDiscard(candidate.id);
        return true;
      }
    }
    if (
      this.service.store.hasPendingWork &&
      !(await this.service.store.hasPendingWork())
    ) {
      this.lastChecked.clear();
      return false;
    }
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
        if (e instanceof ConflictException) return false;
        throw e;
      }
      return true;
    }
    const hasRunningAnalysis = rows.runs.some(
      (r) => r.data.status === "running" && r.data.kind !== "ocr",
    );
    const pending = rows.runs
      .filter(
        (r) =>
          r.data.status === "queued" &&
          (r.data.kind === "ocr" || !hasRunningAnalysis),
      )
      .sort(
        (a, b) =>
          Math.max(a.data.lastPolledAt ?? 0, this.lastChecked.get(a.id) ?? 0) -
          Math.max(b.data.lastPolledAt ?? 0, this.lastChecked.get(b.id) ?? 0),
      )[0];
    if (!pending) return false;
    let prefetchedOcr:
      Awaited<ReturnType<AiGateway["getOcrResult"]>> | undefined;
    if (pending.data.kind === "ocr") {
      const pendingDoc = rows.documents.find(
        (x) => x.id === pending.data.documentId,
      )?.data as MvpDocument | undefined;
      if (pendingDoc?.ocrJobId) {
        try {
          const result = await this.ai.getOcrResult(
            "mvp-workspace",
            pendingDoc.ocrJobId,
          );
          if (["queued", "processing"].includes(result.status)) {
            this.lastChecked.set(pending.id, Date.now());
            return true;
          }
          prefetchedOcr = result;
        } catch {
          // Fall through to claim so permanent OCR lookup errors are recorded cleanly.
        }
      }
    }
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
      if (e instanceof ConflictException) return false;
      throw e;
    }
    if (!claimed) return true;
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
          return true;
        }
        const result =
          prefetchedOcr ?? (await this.ai.getOcrResult("mvp-workspace", jobId));
        if (["queued", "processing"].includes(result.status)) {
          this.lastChecked.set(run.id, Date.now());
          await this.finish(run, () => {}, "queued");
          return true;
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
                const ocrReadable = document.pages.some(
                  (page) =>
                    page.text.trim().length > 0 &&
                    page.quality !== "no_text_detected" &&
                    page.quality !== "recapture_required",
                );
                const normalizedKeywords = normalizeLetterCategories(
                  result.pages.flatMap((page) => page.result?.keywords ?? []),
                  ocrReadable,
                );
                letter.keywords = normalizedKeywords;
                if (normalizedKeywords[0]) {
                  letter.category = normalizedKeywords[0];
                }
                const extracted = extractAddressFromOcrPages(result.pages);
                if (extracted.senderAddress) {
                  letter.senderAddress = extracted.senderAddress;
                  if (extracted.senderPostalCode) {
                    letter.senderPostalCode = extracted.senderPostalCode;
                  } else {
                    delete letter.senderPostalCode;
                  }
                  letter.addressStatus = "extracted";
                } else {
                  delete letter.senderAddress;
                  delete letter.senderPostalCode;
                  letter.addressStatus = ocrReadable ? "missing" : "unchecked";
                }
                const folder = u.get("folders", letter.folderId);
                const displayIndex = buildLetterDisplayIndex(letter, folder);
                if (displayIndex) letter.displayIndex = displayIndex;
                else delete letter.displayIndex;
                u.put("letters", letter);
              }
            }
            u.put("documents", document);
            if (document.replyId) queue(u, document, "rewrite");
            else {
              const letter = document.letterId
                ? u.get("letters", document.letterId)
                : undefined;
              if (letter?.addressStatus !== "missing") {
                queue(u, document, "risk");
                queue(u, document, "replyNecessity");
              }
            }
          },
          "completed",
        );
        this.lastChecked.delete(run.id);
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
                const normalized = normalizeLetterCategories(
                  Array.isArray(output.keywords)
                    ? (output.keywords as string[])
                    : [],
                  true,
                );
                letter.keywords = normalized;
                if (normalized[0]) letter.category = normalized[0];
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
      const prevAutoRetries = Number((run as any).autoRetries ?? 0);
      const canAutoRetry =
        code !== "ANALYSIS_BUSY" &&
        prevAutoRetries < MAX_AUTO_RETRIES &&
        (run.kind === "ocr"
          ? AUTO_RETRY_OCR_CODES.has(code)
          : AUTO_RETRY_ANALYSIS_CODES.has(code));
      await this.finish(
        run,
        (u, live) => {
          if (code === "ANALYSIS_BUSY") {
            live.attempt--;
            return;
          }
          if (canAutoRetry) {
            (live as any).autoRetries = prevAutoRetries + 1;
            live.error = code;
            if (run.kind === "ocr") {
              const d = u.get<MvpDocument>("documents", run.documentId)!;
              delete d.ocrJobId;
              d.status = "queued";
              u.put("documents", d);
            }
            return;
          }
          live.error = code;
          if (run.kind === "ocr") {
            const d = u.get<MvpDocument>("documents", run.documentId)!;
            d.status = "failed";
            u.put("documents", d);
          }
        },
        code === "ANALYSIS_BUSY" || canAutoRetry
          ? "queued"
          : code === "GUIDELINE_NOT_CONFIGURED"
            ? "blocked"
            : "failed",
      );
      if (code !== "ANALYSIS_BUSY") this.lastChecked.delete(run.id);
    }
    return true;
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
    const missingAddress =
      !d.replyId &&
      d.source === "image" &&
      e.processing.ocrStatus === "completed" &&
      e.addressStatus === "missing";
    e.processing.aiStatus =
      missingAddress && ai.length === 0
        ? "skipped"
        : ai.some((r) => ["failed", "blocked"].includes(r.status))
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
    } else if (missingAddress) {
      e.analysis = {
        confidence: null,
        necessity: "unnecessary",
        kind: "unnecessary",
        summary: undefined,
        evidence: [],
        evidenceReasons: {},
        riskSignals: [],
      };
    } else {
      const risk = outputs.find((r) => r.kind === "risk")?.result,
        necessity = outputs.find((r) => r.kind === "replyNecessity")?.result;
      const isRisk = risk?.recommendation === "priority_review";
      const confidences = (
        [risk?.confidence, necessity?.confidence] as unknown[]
      ).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
      const averageConfidence = confidences.length
        ? Math.min(
            99,
            Math.round(
              confidences.reduce((sum, v) => sum + v, 0) / confidences.length,
            ),
          )
        : null;
      const kind = isRisk
        ? "risk"
        : necessity?.recommendation === "possibly_not_needed"
          ? "unnecessary"
          : risk?.recommendation === "no_signal_detected" &&
              necessity?.recommendation === "reply_needed"
            ? "normal"
            : e.processing.aiStatus === "completed"
              ? "undetermined"
              : "awaiting";
      const sourceEvidence =
        kind === "risk"
          ? (risk?.evidence ?? [])
          : kind === "unnecessary" || kind === "normal"
            ? (necessity?.evidence ?? [])
            : [];
      const evidenceReasons: Record<string, string> = {};
      if (kind === "risk" || kind === "unnecessary") {
        for (const item of sourceEvidence) {
          const quote = String(item.quote ?? "");
          const reason =
            typeof (item as { reason?: unknown }).reason === "string"
              ? (item as { reason: string }).reason.trim()
              : "";
          if (quote && reason && !evidenceReasons[quote]) {
            evidenceReasons[quote] = reason;
          }
        }
      }
      const summary =
        kind === "normal"
          ? [necessity?.summary, risk?.summary]
              .map((s) => (typeof s === "string" ? s.trim() : ""))
              .filter(Boolean)
              .join(" ") || undefined
          : kind === "risk"
            ? risk?.summary?.trim() || undefined
            : kind === "unnecessary"
              ? necessity?.summary?.trim() || undefined
              : undefined;
      const ragReferences: RagReference[] =
        kind === "risk" && Array.isArray(risk?.ragReferences)
          ? risk.ragReferences.filter(
              (ref) => ref.polarity === "risk_indicator",
            )
          : [];
      const refById = new Map(ragReferences.map((ref) => [ref.id, ref]));
      const evidenceReferences: Record<string, RagReference> = {};
      if (kind === "risk") {
        for (const item of sourceEvidence) {
          const quote = String(item.quote ?? "");
          const refId =
            typeof (item as { referenceId?: unknown }).referenceId === "string"
              ? (item as { referenceId: string }).referenceId
              : "";
          const refSummary =
            typeof (item as { referenceSummary?: unknown }).referenceSummary ===
            "string"
              ? (item as { referenceSummary: string }).referenceSummary.trim()
              : "";
          const matchedRef = refId ? refById.get(refId) : undefined;
          if (quote && matchedRef && !evidenceReferences[quote]) {
            evidenceReferences[quote] = refSummary
              ? { ...matchedRef, appliedSummary: refSummary }
              : matchedRef;
          }
        }
      }
      const riskTier =
        risk && "riskTier" in risk && risk.riskTier ? risk.riskTier : undefined;
      const riskChecklist =
        risk && "checklist" in risk && risk.checklist
          ? risk.checklist
          : undefined;
      e.analysis = {
        confidence: averageConfidence,
        necessity:
          necessity?.recommendation === "reply_needed"
            ? "needed"
            : necessity?.recommendation === "possibly_not_needed"
              ? "unnecessary"
              : "unknown",
        kind,
        ...(summary ? { summary } : {}),
        ...(riskTier ? { riskTier } : {}),
        ...(riskChecklist ? { riskChecklist } : {}),
        evidence: [...new Set(sourceEvidence.map((q) => String(q.quote)))],
        ...(Object.keys(evidenceReasons).length ? { evidenceReasons } : {}),
        ...(Object.keys(evidenceReferences).length
          ? { evidenceReferences }
          : {}),
        ...(ragReferences.length ? { ragReferences } : {}),
        riskSignals: isRisk ? [risk.summary] : [],
      };
    }
    u.put(table, e);
  }
}
