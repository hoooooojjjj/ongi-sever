import type { ComponentProps, ReactNode } from "react";
import { Badge, Button, TaskFeedback } from "./Primitives";
export interface ProcessingDisplayState {
  id: string;
  ocrStatus:
    | "pending"
    | "processing"
    | "completed"
    | "failed"
    | "unreadable"
    | "skipped";
  aiStatus: "pending" | "processing" | "completed" | "failed" | "skipped";
  error?: string;
}
export const ocrLabels = {
  pending: "OCR 대기",
  processing: "OCR 처리 중",
  completed: "OCR 완료",
  skipped: "OCR 생략 · 텍스트 입력",
  failed: "OCR 실패",
  unreadable: "판독 불가",
};
export const aiLabels = {
  pending: "AI 분석 대기",
  processing: "AI 분석 중",
  completed: "AI 판단 완료",
  failed: "AI 분석 실패",
  skipped: "AI 분석 생략",
};
export function ProcessingSummary({
  total,
  counts,
}: {
  total: number;
  counts: {
    waiting: number;
    active: number;
    completed: number;
    attention: number;
  };
}) {
  return (
    <div className="processing-summary" aria-label="실시간 처리 집계">
      <Badge>접수 {total}</Badge>
      <Badge>분석 대기 {counts.waiting}</Badge>
      <Badge>처리 중 {counts.active}</Badge>
      <Badge tone="success">AI 완료 {counts.completed}</Badge>
      <Badge tone="warning">직접 확인 {counts.attention}</Badge>
    </div>
  );
}
export function ProcessingBadges({ job }: { job: ProcessingDisplayState }) {
  return (
    <div
      className="processing-status"
      data-job-id={job.id}
      data-ocr-status={job.ocrStatus}
      data-ai-status={job.aiStatus}
    >
      <Badge
        tone={
          job.ocrStatus === "failed" || job.ocrStatus === "unreadable"
            ? "warning"
            : job.ocrStatus === "completed"
              ? "success"
              : "neutral"
        }
      >
        {ocrLabels[job.ocrStatus]}
      </Badge>
      <Badge
        tone={
          job.aiStatus === "failed"
            ? "danger"
            : job.aiStatus === "completed"
              ? "success"
              : "neutral"
        }
      >
        {aiLabels[job.aiStatus]}
      </Badge>
    </div>
  );
}
export function ProcessingPanel({
  job,
  onRetry,
  feedback,
  description,
  retryNotice,
  progressLabel = "OCR·AI 처리 단계",
}: {
  job: ProcessingDisplayState;
  onRetry?: () => void;
  feedback?: ComponentProps<typeof TaskFeedback>;
  description?: ReactNode;
  retryNotice?: ReactNode;
  progressLabel?: string;
}) {
  const progress =
    job.aiStatus === "completed"
      ? 4
      : job.aiStatus === "processing"
        ? 3
        : job.ocrStatus === "completed"
          ? 2
          : job.ocrStatus === "processing"
            ? 1
            : 0;
  return (
    <div className="notice processing-panel" aria-live="polite">
      <ProcessingBadges job={job} />
      <progress max={4} value={progress} aria-label={progressLabel} />
      <p>
        {job.error ||
          description ||
          (job.aiStatus === "completed"
            ? "분석 결과가 도착했습니다. 최종 결정은 직원이 합니다."
            : "분석을 처리하고 있습니다.")}
      </p>
      {onRetry && (
        <Button disabled={feedback?.busy} onClick={onRetry}>
          {job.ocrStatus === "completed"
            ? "AI 재시도 · OCR 유지"
            : "OCR 재시도"}
        </Button>
      )}
      {onRetry && retryNotice && <small>{retryNotice}</small>}
      {feedback && <TaskFeedback {...feedback} />}
    </div>
  );
}
