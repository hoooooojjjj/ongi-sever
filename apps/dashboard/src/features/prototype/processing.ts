import type { Command, DemoState, Letter, Reply } from "./model";
import type { MockScenario, ProcessingJob } from "./processing-model";
import { desiredStage, processingActive, queuedJob } from "./processing-model";
import { sampleLetter, sampleReply } from "./fixtures";
export function queueLetter(l: Letter, index: number, at: number) {
  const scenario: MockScenario = (
    ["success", "success", "unreadable", "ocr_failed", "ai_failed"] as const
  )[index % 5];
  l.processing = queuedJob(index, 1, at, scenario);
  l.text = "";
  l.analysis = {
    kind: "awaiting",
    necessity: "unknown",
    confidence: null,
    evidence: [],
    riskSignals: [],
  };
  l.category = "기타";
  l.keywords = [];
  return l;
}
export function queueReply(
  r: Reply,
  index: number,
  at: number,
  scenario: MockScenario = "success",
) {
  r.processing = queuedJob(index, r.version, at, scenario);
  r.text = "";
  r.recommendation = "analyzing";
  r.confidence = null;
  r.issues = [];
  r.evidence = [];
  r.rag = "";
  r.evaluation = [];
  r.feedbackIssues = [];
  return r;
}
export function applyProcessingTick(
  current: DemoState,
  command: Extract<Command, { type: "processingTick" }>,
): DemoState {
  const existing =
    command.target === "letter"
      ? current.letters.find((x) => x.id === command.id)
      : current.replies.find((x) => x.id === command.id);
  if (
    !existing ||
    !processingActive(existing.processing) ||
    existing.processing.id !== command.jobId ||
    existing.processing.inputVersion !== command.inputVersion ||
    ("version" in existing && existing.version !== command.inputVersion)
  )
    return current;
  const desired = desiredStage(existing.processing, command.at);
  if (
    desired.ocrStatus === existing.processing.ocrStatus &&
    desired.aiStatus === existing.processing.aiStatus
  )
    return current;
  // A stale timestamp cannot regress a stage that another tab already committed.
  if (command.at < existing.processing.updatedAt) return current;
  const s = structuredClone(current);
  const entity =
    command.target === "letter"
      ? s.letters.find((x) => x.id === command.id)!
      : s.replies.find((x) => x.id === command.id)!;
  const job = entity.processing;
  Object.assign(job, desired, { updatedAt: command.at });
  if (command.target === "letter") {
    const l = entity as Letter;
    const result = sampleLetter(
      job.sampleIndex,
      l.folderId,
      l.receivedAt,
      l.region,
      l.pages,
    );
    if (job.ocrStatus === "completed") {
      l.text = result.text;
      if (existing.processing.ocrStatus !== "completed")
        l.keywords = result.keywords;
    }
    if (job.ocrStatus === "unreadable")
      l.analysis = {
        kind: "unreadable",
        necessity: "unknown",
        confidence: null,
        evidence: [],
        riskSignals: [],
      };
    if (job.aiStatus === "completed") {
      l.analysis = result.analysis;
      if (l.status === "pending" && !l.decision && !l.reviewResumedAt)
        l.category = result.category;
    }
  } else {
    const r = entity as Reply;
    const recommendation = job.sampleIndex % 3 === 1 ? "rewrite" : "pass";
    const result = sampleReply(
      r.letterId,
      r.postmanId,
      r.submittedAt,
      recommendation,
      r.pages,
    );
    if (job.ocrStatus === "completed") r.text = result.text;
    if (job.ocrStatus === "unreadable") r.recommendation = "unreadable";
    if (job.aiStatus === "completed") {
      r.recommendation = result.recommendation;
      r.confidence = result.confidence;
      r.issues = result.issues;
      r.evidence = result.evidence;
      r.rag = result.rag;
    }
  }
  // Technical completion never modifies business status, staff memo, decision or assignment.
  return s;
}
export function retriedJob(old: ProcessingJob, at: number): ProcessingJob {
  const job = queuedJob(
    old.scenario === "unreadable" ? 0 : old.sampleIndex,
    old.inputVersion,
    at,
    "success",
    old.attempt + 1,
  );
  // AI-only retry reuses successful OCR and never repeats it.
  if (old.ocrStatus === "completed")
    return {
      ...job,
      ocrStartedAt: old.ocrStartedAt,
      ocrFinishedAt: old.ocrFinishedAt,
      ocrStatus: "completed",
      aiStartedAt: at + 500,
      aiFinishedAt: at + 2900,
    };
  return job;
}
