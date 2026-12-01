import { createId } from "../../shared/id";
export type OcrStatus =
  "pending" | "processing" | "completed" | "failed" | "unreadable" | "skipped";
export type AiStatus =
  "pending" | "processing" | "completed" | "failed" | "skipped";
export type ProcessingTarget = "letter" | "reply";
export type MockScenario =
  "success" | "unreadable" | "ocr_failed" | "ai_failed";
export interface ProcessingJob {
  id: string;
  inputVersion: number;
  sampleIndex: number;
  scenario: MockScenario;
  attempt: number;
  queuedAt: number;
  ocrStartedAt: number;
  ocrFinishedAt: number;
  aiStartedAt: number;
  aiFinishedAt: number;
  ocrStatus: OcrStatus;
  aiStatus: AiStatus;
  updatedAt: number;
  error: string;
}
export function queuedJob(
  index: number,
  inputVersion: number,
  at: number,
  scenario: MockScenario = "success",
  attempt = 1,
): ProcessingJob {
  const ocrStartedAt = at + 1000 + (index % 5) * 200;
  const ocrFinishedAt = ocrStartedAt + 1800 + (index % 5) * 700;
  const aiStartedAt = ocrFinishedAt + 700;
  return {
    id: createId(),
    inputVersion,
    sampleIndex: index,
    scenario,
    attempt,
    queuedAt: at,
    ocrStartedAt,
    ocrFinishedAt,
    aiStartedAt,
    aiFinishedAt: aiStartedAt + 2400 + (index % 5) * 600,
    ocrStatus: "pending",
    aiStatus: "pending",
    updatedAt: at,
    error: "",
  };
}
export function settledJob(
  inputVersion = 1,
  unreadable = false,
): ProcessingJob {
  return {
    ...queuedJob(0, inputVersion, 0, unreadable ? "unreadable" : "success"),
    ocrStatus: unreadable ? "unreadable" : "completed",
    aiStatus: unreadable ? "skipped" : "completed",
  };
}
export function desiredStage(
  job: ProcessingJob,
  at: number,
): Pick<ProcessingJob, "ocrStatus" | "aiStatus" | "error"> {
  if (at < job.ocrStartedAt)
    return { ocrStatus: "pending", aiStatus: "pending", error: "" };
  if (at < job.ocrFinishedAt)
    return { ocrStatus: "processing", aiStatus: "pending", error: "" };
  if (job.scenario === "ocr_failed")
    return {
      ocrStatus: "failed",
      aiStatus: "skipped",
      error:
        "모의 OCR 처리에 실패했습니다. 재시도하거나 사본을 직접 확인해 주세요.",
    };
  if (job.scenario === "unreadable")
    return {
      ocrStatus: "unreadable",
      aiStatus: "skipped",
      error:
        "사본을 판독할 수 없어 AI 분석을 생략했습니다. 직원이 직접 확인해 주세요.",
    };
  if (at < job.aiStartedAt)
    return { ocrStatus: "completed", aiStatus: "pending", error: "" };
  if (at < job.aiFinishedAt)
    return { ocrStatus: "completed", aiStatus: "processing", error: "" };
  return {
    ocrStatus: "completed",
    aiStatus: job.scenario === "ai_failed" ? "failed" : "completed",
    error:
      job.scenario === "ai_failed"
        ? "모의 AI 분석에 실패했습니다. OCR 결과는 유지됩니다."
        : "",
  };
}
export function processingActive(job: ProcessingJob) {
  return (
    ["pending", "processing"].includes(job.ocrStatus) ||
    ["pending", "processing"].includes(job.aiStatus)
  );
}
export function nextProcessingAt(
  job: ProcessingJob,
  now: number,
): number | null {
  if (!processingActive(job)) return null;
  const desired = desiredStage(job, now);
  if (desired.ocrStatus !== job.ocrStatus || desired.aiStatus !== job.aiStatus)
    return now;
  return (
    [
      job.ocrStartedAt,
      job.ocrFinishedAt,
      job.aiStartedAt,
      job.aiFinishedAt,
    ].find((at) => at > now) ?? null
  );
}
export function needsDirectReview(job: ProcessingJob) {
  return (
    job.ocrStatus === "unreadable" ||
    job.ocrStatus === "failed" ||
    job.aiStatus === "failed"
  );
}
export function processingCounts(items: { processing: ProcessingJob }[]) {
  return {
    waiting: items.filter(
      (x) =>
        x.processing.ocrStatus === "pending" ||
        (["completed", "skipped"].includes(x.processing.ocrStatus) &&
          x.processing.aiStatus === "pending"),
    ).length,
    active: items.filter(
      (x) =>
        x.processing.ocrStatus === "processing" ||
        x.processing.aiStatus === "processing",
    ).length,
    completed: items.filter((x) => x.processing.aiStatus === "completed")
      .length,
    attention: items.filter((x) => needsDirectReview(x.processing)).length,
  };
}
