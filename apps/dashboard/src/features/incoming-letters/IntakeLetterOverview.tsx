import { useState } from "react";
import type { Folder, Letter } from "../prototype/model";
import { isLetterUrgent } from "./folders";
import { dateLabel } from "../../shared/ui/Primitives";
import rightIcon from "../../assets/icons/figma-w02-right.svg";
import { usePrototype, useTask } from "../prototype/PrototypeContext";

export type IntakeLetterList = "needs" | "complete" | "discarded";

export function IntakeLetterOverview({
  letters,
  folders,
  sort,
  onSort,
  onOpen,
  initialList = "needs",
}: {
  letters: Letter[];
  folders: Folder[];
  sort: string;
  onSort: (sort: string) => void;
  onOpen: (letter: Letter) => void;
  initialList?: IntakeLetterList;
}) {
  const { data } = usePrototype();
  const task = useTask();
  const [list, setList] = useState<IntakeLetterList>(initialList);
  const needs = letters
    .filter((letter) => letter.status === "pending" || letter.status === "held")
    .sort(
      (a, b) =>
        (sort === "priority"
          ? Number(isLetterUrgent(b)) - Number(isLetterUrgent(a))
          : 0) ||
        a.receivedAt.localeCompare(b.receivedAt) ||
        a.id.localeCompare(b.id),
    );
  const complete = letters.filter(
    (letter) =>
      !!letter.decision &&
      letter.status !== "held" &&
      letter.status !== "discarded",
  );
  const discarded = letters.filter((letter) => letter.status === "discarded");
  const visible =
    list === "needs" ? needs : list === "complete" ? complete : discarded;
  const label =
    list === "needs"
      ? "아직 분류되지 않은 편지"
      : list === "complete"
        ? "분류 완료된 편지"
        : "휴지통";

  return (
    <section className="intake-letter-overview" aria-label={label}>
      {task.error && <p role="alert">{task.error}</p>}
      <div className="intake-letter-overview-heading">
        <h2>
          {label} {visible.length}통이 있어요.
        </h2>
        {list === "needs" && (
          <div
            className="intake-letter-sort"
            role="group"
            aria-label="편지 정렬"
          >
            <button
              type="button"
              className={sort === "priority" ? "active" : ""}
              onClick={() => onSort("priority")}
            >
              중요도 순
            </button>
            <button
              type="button"
              className={sort !== "priority" ? "active" : ""}
              onClick={() => onSort("deadline")}
            >
              오래된 순
            </button>
          </div>
        )}
      </div>
      <div className="intake-letter-table-wrap">
        <table className="intake-letter-table">
          <thead>
            <tr>
              <th>인덱스 · 편지 ID</th>
              <th>수거 지역 · 수거자</th>
              <th>카테고리</th>
              <th>AI 판단</th>
              <th>상태</th>
              <th aria-label="상세 이동" />
            </tr>
          </thead>
          <tbody>
            {visible.map((letter) => {
              const folder = folders.find(
                (item) => item.id === letter.folderId,
              );
              const analyzing = ["pending", "processing"].includes(
                letter.processing.aiStatus,
              );
              const unreadable =
                letter.analysis.kind === "unreadable" ||
                ["failed", "unreadable"].includes(letter.processing.ocrStatus);
              const risk = isLetterUrgent(letter);
              const recommendation = analyzing
                ? "AI 분석 중"
                : unreadable
                  ? "판독 불가 · 직접 확인"
                  : letter.analysis.kind === "risk"
                    ? "고위험 의심"
                    : letter.analysis.kind === "normal"
                      ? "일반"
                      : letter.analysis.kind === "unnecessary"
                        ? "폐기 추천"
                        : "직원 확인 필요";
              const status =
                letter.status === "pending"
                  ? analyzing
                    ? "분석 중"
                    : "검토 필요"
                  : letter.status === "held"
                    ? "보류"
                    : letter.status === "discarded"
                      ? "폐기 확정"
                      : letter.decision === "risk"
                        ? "고위험군 확정"
                        : letter.decision === "normal"
                          ? "일반 확정"
                          : "처리 완료";
              return (
                <tr
                  key={letter.id}
                  className={`${risk && list === "needs" ? "priority" : ""} ${analyzing ? "analyzing" : ""}`}
                  tabIndex={0}
                  aria-label={`${letter.id} 편지 상세 보기`}
                  onClick={() => onOpen(letter)}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onOpen(letter);
                    }
                  }}
                >
                  <td>
                    <strong>{letter.id}</strong>
                    <small>{dateLabel(letter.receivedAt)}</small>
                  </td>
                  <td>
                    {letter.region || "지역 정보 없음"}
                    <small>{folder?.volunteer || "수거자 정보 없음"}</small>
                  </td>
                  <td>
                    {letter.keywords?.length ? (
                      letter.keywords.map((keyword) => (
                        <span className="intake-category-chip" key={keyword}>
                          {keyword}
                        </span>
                      ))
                    ) : letter.category ? (
                      <span className="intake-category-chip">
                        {letter.category}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    <span
                      className={`intake-ai-chip ${risk ? "risk" : letter.analysis.kind === "normal" ? "normal" : ""} ${unreadable ? "unreadable" : ""}`}
                    >
                      {recommendation}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`intake-state-chip ${letter.status === "pending" ? "pending" : letter.status === "held" ? "held" : ""}`}
                    >
                      {status}
                    </span>
                    {letter.status === "held" && letter.holdReason && (
                      <small>{letter.holdReason}</small>
                    )}
                  </td>
                  <td>
                    {list === "discarded" &&
                    letter.discardedAt &&
                    Date.now() <
                      Date.parse(letter.discardedAt) + 30 * 86400000 ? (
                      <button
                        type="button"
                        disabled={task.busy}
                        onClick={(event) => {
                          event.stopPropagation();
                          void task.run(() => data.restoreDiscarded(letter.id));
                        }}
                      >
                        복원
                      </button>
                    ) : (
                      <img src={rightIcon} alt="" />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!visible.length && (
          <p className="intake-letter-empty">{label}가 없습니다.</p>
        )}
      </div>
      <nav className="intake-letter-links" aria-label="다른 편지 목록">
        <button
          type="button"
          aria-current={list === "discarded" ? "page" : undefined}
          onClick={() => setList("discarded")}
        >
          휴지통 {discarded.length}
        </button>
        <button
          type="button"
          aria-current={list === "complete" ? "page" : undefined}
          onClick={() => setList("complete")}
        >
          분류 완료된 편지 {complete.length}
        </button>
        {list !== "needs" && (
          <button type="button" onClick={() => setList("needs")}>
            분류 필요 목록 {needs.length}
          </button>
        )}
      </nav>
    </section>
  );
}
