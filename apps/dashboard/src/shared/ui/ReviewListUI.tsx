import type { ReactNode } from "react";
export function ReviewMetricCards({
  items,
}: {
  items: { label: string; count: number; hint: string; attention?: boolean }[];
}) {
  return (
    <div className="review-list-metrics">
      {items.map((item) => (
        <section key={item.label} className={item.attention ? "attention" : ""}>
          <span>{item.label}</span>
          <strong>{item.count}통</strong>
          <small>{item.hint}</small>
        </section>
      ))}
    </div>
  );
}
export function ReviewSelectionBar({
  count,
  children,
}: {
  count: number;
  children: ReactNode;
}) {
  return count > 0 ? (
    <div className="review-list-selection">
      <strong>{count}통 선택됨</strong>
      <div>{children}</div>
    </div>
  ) : null;
}
