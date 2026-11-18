import type { DemoState } from "./model";
import { queuedJob, settledJob } from "./processing-model";
import { restorePendingSelections } from "./selection";
/** Preserve IDs, images, submissions and history from the previous local demo. */
export function migrateDemoState(value: unknown): DemoState {
  if (!value || typeof value !== "object")
    throw new Error("Invalid demo state");
  const raw = value as DemoState & { version: number };
  if (
    ![1, 2, 3].includes(raw.version) ||
    !Array.isArray(raw.letters) ||
    !Array.isArray(raw.folders) ||
    !Array.isArray(raw.replies) ||
    !Array.isArray(raw.meetings) ||
    !Array.isArray(raw.imports) ||
    !Number.isFinite(Date.parse(raw.now))
  )
    throw new Error("Invalid demo state");
  const state = structuredClone(raw);
  const legacy = Number(state.version) === 1;
  state.version = 3;
  state.inbox ??= {
    folderIds: state.folders.map((f) => f.id),
    replyVersions: Object.fromEntries(
      state.replies.map((r) => [r.id, r.version]),
    ),
  };
  for (const l of state.letters) {
    if (l.status === "held") {
      const held = [...l.history]
        .reverse()
        .find((h) => h.action === "직원 분류: hold");
      l.holdReason ??= held?.note || l.memo || undefined;
      l.heldAt ??= held?.at;
      delete l.decision;
      delete l.reviewResumedAt;
    }
    l.processing ??= settledJob(1, l.analysis.kind === "unreadable");
    // Old local demo records predate OCR keywords; retain their synthetic category.
    if (l.keywords === undefined && l.processing.ocrStatus === "completed")
      l.keywords = [l.category];
    if (legacy && l.analysis.confidence !== null) {
      l.analysis.sampleConfidence = l.analysis.confidence;
      l.analysis.confidence = null;
    }
    l.analysis.necessity ??=
      l.analysis.kind === "unnecessary"
        ? "unnecessary"
        : l.analysis.kind === "unreadable"
          ? "unknown"
          : "needed";
    if (
      legacy &&
      ((l.status as string) === "auto_discarded" ||
        (l.status === "available" &&
          l.history.some(
            (h) => h.action.includes("7일 경과") && h.actor === "시연 시스템",
          )))
    ) {
      l.status = "pending";
      delete l.decision;
      l.history.push({
        at: state.now,
        action: "정책 반영 · 직원 재검토",
        actor: "시연 데이터 마이그레이션",
        note: "기존 자동 처리 이력과 사본을 보존하고 직원 판단을 기다립니다.",
      });
    }
  }
  for (const r of state.replies) {
    r.feedbackIssues ??= r.status === "revision" ? [...r.issues] : [];
    r.processing ??=
      r.recommendation === "analyzing" && r.status === "review"
        ? queuedJob(2, r.version, Date.now())
        : settledJob(r.version, r.recommendation === "unreadable");
    for (const v of r.previousVersions ?? []) {
      v.feedbackIssues ??= v.status === "revision" ? [...v.issues] : [];
      v.processing ??= settledJob(v.version, v.recommendation === "unreadable");
    }
    if (legacy && r.confidence !== null) {
      r.sampleConfidence = r.confidence;
      r.confidence = null;
    }
    r.previousVersions ??= [];
    if (r.status === "shipping") r.approvedVersion ??= r.version;
  }
  return restorePendingSelections(state);
}
