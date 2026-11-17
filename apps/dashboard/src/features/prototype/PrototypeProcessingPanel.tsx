import { apiMode } from "./api-mode";
import type { ProcessingJob, ProcessingTarget } from "./processing-model";
import { needsDirectReview } from "./processing-model";
import { usePrototype, useTask } from "./PrototypeContext";
import { ProcessingPanel } from "../../shared/ui/ProcessingStatus";

/** Service observation and retry policy belong to the feature, not shared UI. */
export function PrototypeProcessingPanel({
  job,
  target,
  id,
  canRetry = true,
}: {
  job: ProcessingJob;
  target: ProcessingTarget;
  id: string;
  canRetry?: boolean;
}) {
  const { data } = usePrototype();
  const task = useTask();
  const current = data.processing.getStatus(target, id) ?? job;
  return (
    <ProcessingPanel
      job={current}
      onRetry={
        canRetry && needsDirectReview(current)
          ? () => {
              void task.run(
                () => data.processing.retry({ target, id }),
                apiMode()
                  ? "실제 처리 재시도를 접수했습니다."
                  : "가상 작업 재시도를 접수했습니다.",
              );
            }
          : undefined
      }
      feedback={task}
      progressLabel={apiMode() ? "OCR·AI 처리 단계" : "가상 OCR·AI 처리 단계"}
      description={
        apiMode()
          ? "처리 결과를 확인한 뒤 직원이 최종 판단합니다."
          : current.aiStatus === "completed"
            ? "가상 분석 결과가 도착했습니다. 최종 결정은 직원이 합니다."
            : "합성 자료를 비동기로 처리하고 있어요. 원본 사본은 지금 확인할 수 있습니다."
      }
      retryNotice={
        apiMode()
          ? "실패한 처리만 다시 실행합니다. 외부 OCR·AI 호출 비용이 발생할 수 있습니다."
          : "재시도는 성공하는 합성 시나리오로 진행합니다. 실제 이미지 분석은 하지 않습니다."
      }
    />
  );
}
