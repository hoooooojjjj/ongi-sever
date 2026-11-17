import { Tabs } from "./Primitives";
export type ReviewMode = "quick" | "detailed";
export function ReviewModeTabs({
  value,
  onChange,
  quick,
  detailed,
}: {
  value: ReviewMode;
  onChange: (mode: ReviewMode) => void;
  quick: number;
  detailed: number;
}) {
  return (
    <div className="review-modes">
      <Tabs
        value={value}
        onChange={(v) => onChange(v as ReviewMode)}
        items={[
          { id: "quick", label: `빠른 확인 ${quick}` },
          { id: "detailed", label: `정밀 검토 ${detailed}` },
        ]}
      />
      <p className="muted">
        {value === "quick"
          ? "사본과 판단 근거를 직접 확인한 항목만 선택해 확정합니다. 빠른 확인은 자동 승인이 아닙니다."
          : "위험 신호·판독 불가·처리 실패·불충분한 결과와 직원 지정 항목을 상세에서 직접 검토합니다."}
      </p>
    </div>
  );
}
