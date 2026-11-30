import { useState, useMemo } from "react";
import { shortCode } from "../../shared/code";
import type { Folder, Letter } from "../prototype/model";
import { isLetterUrgent, isLetterDiscarded, summarizeFolder } from "./folders";
import { formatFolderDisplayTitle } from "./IntakeFoldersTable";
import { usePrototype } from "../prototype/PrototypeContext";
import chevronDownIcon from "../../assets/icons/figma-down.svg";
import figmaTrashIcon from "../../assets/icons/figma-w03-trash.svg";
import figmaCheckIcon from "../../assets/icons/figma-w03-check.svg";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"] as const;

function formatReceivedAt(isoStr: string): string {
  try {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "접수 일시 미정";
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return `접수 ${mm}.${dd} ${hh}:${min}`;
  } catch {
    return "접수 일시 미정";
  }
}

function formatDeadlineChip(
  daysLeft: number | null,
  reviewDueAt: number | null,
): string {
  if (daysLeft === null || !reviewDueAt) return "검토 기한 미정";
  const d = new Date(reviewDueAt);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const day = WEEKDAYS[d.getDay()];
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `일반 편지 검토 기한 D-${daysLeft} · ${mm}.${dd}(${day}) ${hh}:${min}`;
}

export function FolderLettersList({
  folder,
  letters,
  now,
  onBack,
  onOpenLetter,
}: {
  folder: Folder;
  letters: Letter[];
  now: string;
  onBack: () => void;
  onOpenLetter: (letterId: string, navigationIds: string[]) => void;
}) {
  const { state } = usePrototype();
  const folderSummary = useMemo(
    () => summarizeFolder(folder, letters, state.inbox.folderIds, now),
    [folder, letters, state.inbox.folderIds, now],
  );

  const urgentLetters = useMemo(
    () => letters.filter((l) => isLetterUrgent(l)),
    [letters],
  );
  const normalLetters = useMemo(
    () =>
      letters.filter(
        (l) =>
          l.analysis.kind === "normal" &&
          !isLetterUrgent(l) &&
          !isLetterDiscarded(l),
      ),
    [letters],
  );
  const discardLetters = useMemo(
    () => letters.filter((l) => isLetterDiscarded(l)),
    [letters],
  );

  const counts = {
    all: letters.length,
    urgent: urgentLetters.length,
    normal: normalLetters.length,
    discard: discardLetters.length,
  };

  const [tab, setTab] = useState<
    "all" | "urgent" | "normal" | "discard" | "complete"
  >("all");
  const [sort, setSort] = useState<"urgent" | "recent" | "code">("urgent");

  const folderTitle = formatFolderDisplayTitle(
    folder.collectedAt,
    folder.region,
  );

  const filteredLetters = useMemo(() => {
    let result = letters;
    if (tab === "urgent") result = urgentLetters;
    else if (tab === "normal") result = normalLetters;
    else if (tab === "discard") result = discardLetters;
    else if (tab === "complete")
      result = letters.filter((l) => !!l.decision && l.status !== "held");

    return [...result].sort((a, b) => {
      if (sort === "urgent") {
        const aUrgent = isLetterUrgent(a);
        const bUrgent = isLetterUrgent(b);
        if (aUrgent !== bUrgent) return aUrgent ? -1 : 1;
        return b.receivedAt.localeCompare(a.receivedAt);
      }
      if (sort === "recent") {
        return b.receivedAt.localeCompare(a.receivedAt);
      }
      if (sort === "code") {
        return a.id.localeCompare(b.id);
      }
      return 0;
    });
  }, [letters, tab, urgentLetters, normalLetters, discardLetters, sort]);

  return (
    <div className="folder-detail-page">
      {/* 1. Breadcrumb */}
      <nav className="folder-breadcrumb" aria-label="경로 탐색">
        <button type="button" className="breadcrumb-link" onClick={onBack}>
          고민 편지 분류
        </button>
        <span className="breadcrumb-separator" aria-hidden="true">
          ›
        </span>
        <span className="breadcrumb-current">{folderTitle}</span>
      </nav>

      {/* 2. Title & Chips */}
      <div className="folder-header-row">
        <h1 className="folder-page-title">{folderTitle}</h1>
        <div className="folder-chips-group">
          <span className="chip-outline">{folder.region}</span>
          <span className="chip-outline">{letters.length}통</span>
          <span className="chip-outline">
            {formatReceivedAt(folder.receivedAt)}
          </span>
          <div className="folder-header-spacer" />
          <span
            className="chip-yellow-deadline"
            title="검토 기한 안내이며 자동 공개를 의미하지 않습니다"
          >
            {formatDeadlineChip(
              folderSummary.daysLeft,
              folderSummary.reviewDueAt,
            )}
          </span>
        </div>
      </div>

      {/* 3. Tabs & Sort Toolbar */}
      <div className="folder-tabs-toolbar">
        <div className="folder-pill-tabs" role="tablist" aria-label="편지 필터">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "all"}
            className={`folder-pill-tab ${tab === "all" ? "active" : ""}`}
            onClick={() => {
              setTab("all");
            }}
          >
            전체 {counts.all}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "urgent"}
            className={`folder-pill-tab ${tab === "urgent" ? "active" : ""}`}
            onClick={() => {
              setTab("urgent");
            }}
          >
            우선 검토 {counts.urgent}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "normal"}
            className={`folder-pill-tab ${tab === "normal" ? "active" : ""}`}
            onClick={() => {
              setTab("normal");
            }}
          >
            일반 {counts.normal}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "discard"}
            className={`folder-pill-tab ${tab === "discard" ? "active" : ""}`}
            onClick={() => {
              setTab("discard");
            }}
          >
            <img src={figmaTrashIcon} alt="" /> 휴지통 {counts.discard}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "complete"}
            className={`folder-pill-tab ${tab === "complete" ? "active" : ""}`}
            onClick={() => {
              setTab("complete");
            }}
          >
            <img src={figmaCheckIcon} alt="" /> 처리 완료{" "}
            {folderSummary.classified}
          </button>
        </div>

        <div className="folder-toolbar-spacer" />

        <div className="folder-sort-wrapper">
          <select
            className="folder-sort-select"
            value={sort}
            onChange={(e) => setSort(e.target.value as any)}
            aria-label="편지 정렬 기준"
          >
            <option value="urgent">우선 검토 먼저</option>
            <option value="recent">최신 접수 순</option>
            <option value="code">편지 코드 순</option>
          </select>
          <img
            src={chevronDownIcon}
            alt=""
            className="sort-chevron-icon"
            aria-hidden="true"
          />
        </div>
      </div>

      {/* 5. Letters Table */}
      <div className="folder-letters-table-wrap">
        <table className="folder-letters-table" aria-label="폴더 편지 목록">
          <thead>
            <tr>
              <th className="th-code">인덱스</th>
              <th className="th-category">카테고리</th>
              <th className="th-ai">AI 판단</th>
              <th className="th-status">상태</th>
            </tr>
          </thead>
          <tbody>
            {filteredLetters.map((l) => {
              const isUrgent = isLetterUrgent(l);
              const isUnreadable =
                l.analysis.kind === "unreadable" ||
                l.processing.ocrStatus === "unreadable" ||
                l.processing.ocrStatus === "failed";
              const isRisk =
                l.analysis.kind === "risk" ||
                (!!l.riskSignal && l.riskSignal !== "-");
              const recommendedDiscard =
                l.analysis.kind === "unnecessary" ||
                l.analysis.necessity === "unnecessary";

              const rowClassName = [
                "folder-letter-row",
                isUrgent ? "row-urgent" : "",
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <tr
                  key={l.id}
                  className={rowClassName}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onOpenLetter(
                        l.id,
                        filteredLetters.map((item) => item.id),
                      );
                    }
                  }}
                  onClick={() =>
                    onOpenLetter(
                      l.id,
                      filteredLetters.map((item) => item.id),
                    )
                  }
                >
                  {/* 주소가 제공되지 않는 현재 계약에서는 실제 편지 코드를 인덱스로 사용한다. */}
                  <td className="td-code">
                    <strong>편지 #{shortCode(l.id)}</strong>
                    <small>{l.id}</small>
                  </td>

                  {/* 3. 카테고리 */}
                  <td className="td-category">
                    {isUnreadable ? (
                      <span className="text-muted">—</span>
                    ) : l.keywords?.length ? (
                      l.keywords.map((keyword) => (
                        <span className="chip-category" key={keyword}>
                          {keyword}
                        </span>
                      ))
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>

                  {/* AI 판단 */}
                  <td className="td-ai">
                    {isRisk ? (
                      <span className="chip-ai-risk">● 고위험 의심</span>
                    ) : isUnreadable ? (
                      <span className="chip-ai-dashed">
                        판독 불가 · 직접 확인
                      </span>
                    ) : recommendedDiscard ? (
                      <span className="chip-ai-discard">답장 불필요 추천</span>
                    ) : l.analysis.kind === "normal" ? (
                      <span className="text-ai-normal">일반</span>
                    ) : (
                      <span className="text-muted">
                        {l.processing.aiStatus === "failed"
                          ? "AI 분석 실패"
                          : l.analysis.kind === "undetermined"
                            ? "판단 유보 · 확인 필요"
                            : "AI 분석 대기·진행 중"}
                      </span>
                    )}
                  </td>

                  {/* 상태 */}
                  <td className="td-status">
                    {l.decision === "normal" ? (
                      <span className="chip-status-confirmed">
                        직원 확정 · 등록됨
                      </span>
                    ) : l.decision === "risk" || l.status === "meeting" ? (
                      <span className="chip-status-meeting">고위험군</span>
                    ) : l.decision === "discard" || l.status === "discarded" ? (
                      <span className="chip-status-discarded">폐기됨</span>
                    ) : ["pending", "processing"].includes(
                        l.processing.aiStatus,
                      ) ||
                      ["pending", "processing"].includes(
                        l.processing.ocrStatus,
                      ) ? (
                      <span className="text-status-deadline">AI 분석 중</span>
                    ) : isUrgent ? (
                      <span className="chip-status-need-review">검토 필요</span>
                    ) : (
                      <span className="text-status-deadline">
                        {folderSummary.daysLeft === null
                          ? "검토 필요"
                          : `검토 기한 D-${folderSummary.daysLeft}`}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {filteredLetters.length === 0 && (
          <div className="folder-letters-empty">
            조건에 해당하는 편지가 없습니다.
          </div>
        )}
      </div>
    </div>
  );
}
