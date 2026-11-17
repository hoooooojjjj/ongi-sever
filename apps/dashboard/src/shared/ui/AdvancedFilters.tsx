import type { ReactNode } from "react";
export function AdvancedFilters({
  children,
  active = 0,
}: {
  children: ReactNode;
  active?: number;
}) {
  return (
    <details className="advanced-filters">
      <summary>상세 필터{active > 0 ? " · " + active + "개 적용" : ""}</summary>
      <div className="toolbar">{children}</div>
    </details>
  );
}
