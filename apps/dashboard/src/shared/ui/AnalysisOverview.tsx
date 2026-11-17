import type { ProcessingJob } from "../../features/prototype/processing-model";
import { Badge } from "./Primitives";
/** Compact list status. Full OCR/AI stages and evidence remain in the detail panel. */
export function AnalysisOverview({
  job,
  purpose,
  result,
  attention = false,
}: {
  job: ProcessingJob;
  purpose: "사전 분석" | "답장 검수";
  result: string;
  attention?: boolean;
}) {
  const failure = job.ocrStatus === "failed" || job.aiStatus === "failed";
  const label =
    job.ocrStatus === "pending"
      ? "OCR 대기"
      : job.ocrStatus === "processing"
        ? "OCR 처리 중"
        : job.ocrStatus === "unreadable"
          ? "판독 불가 · 직접 확인"
          : job.ocrStatus === "failed"
            ? "OCR 실패 · 직접 확인"
            : job.aiStatus === "pending"
              ? "AI " + purpose + " 대기"
              : job.aiStatus === "processing"
                ? "AI " + purpose + " 중"
                : job.aiStatus === "failed"
                  ? "AI " + purpose + " 실패"
                  : job.aiStatus === "skipped"
                    ? "AI 생략 · 직접 확인"
                    : result;
  return (
    <Badge
      tone={
        failure
          ? "danger"
          : attention || job.ocrStatus === "unreadable"
            ? "warning"
            : job.aiStatus === "completed"
              ? "success"
              : "neutral"
      }
    >
      {label}
    </Badge>
  );
}
