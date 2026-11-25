import { useState, useMemo } from "react";
import { shortCode } from "../../shared/code";
import type { Folder, Letter } from "../prototype/model";
import { isLetterUrgent, isLetterDiscarded, summarizeFolder } from "./folders";
import { formatFolderDisplayTitle } from "./IntakeFoldersTable";
import { usePrototype, useTask } from "../prototype/PrototypeContext";
import { Modal, Button, TaskFeedback } from "../../shared/ui/Primitives";
import chevronDownIcon from "../../assets/icons/figma-down.svg";
import checkIcon from "../../assets/icons/check-icon.svg";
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
  const { state, data } = usePrototype();
  const task = useTask();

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
  const [selected, setSelected] = useState<string[]>([]);

  // Confirmation modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTitle, setModalTitle] = useState("");
  const [modalMessage, setModalMessage] = useState("");
  const [modalAction, setModalAction] = useState<() => Promise<void>>(
    () => async () => {},
  );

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

  const selectables = useMemo(() => {
    if (tab === "discard") return [];
    return filteredLetters.filter(
      (l) =>
        l.status === "pending" &&
        !l.decision &&
        !isLetterDiscarded(l) &&
        l.processing.aiStatus === "completed" &&
        ["completed", "skipped"].includes(l.processing.ocrStatus) &&
        l.analysis.kind !== "unreadable",
    );
  }, [tab, filteredLetters]);

  const activeIds = useMemo(
    () => selected.filter((id) => selectables.some((l) => l.id === id)),
    [selected, selectables],
  );

  const isAllSelected =
    selectables.length > 0 && activeIds.length === selectables.length;

  function toggleAll() {
    if (isAllSelected) {
      setSelected([]);
    } else {
      setSelected(selectables.map((l) => l.id));
    }
  }

  function toggleSelect(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  // Handle single dropdown change
  async function handleClassifySingle(
    letter: Letter,
    newDecision: "normal" | "risk" | "discard",
  ) {
    const isUrgent = isLetterUrgent(letter) || letter.analysis.kind === "risk";

    if (newDecision === "normal" && isUrgent) {
      // Need confirmation modal
      setModalTitle("고위험 의심 편지 확정 확인");
      setModalMessage(
        `해당 편지(#${letter.id})는 AI가 고위험 의심으로 분류했습니다. 정말 일반 편지로 확정하시겠습니까?\n확정 시 우체부 앱에 즉시 등록됩니다.`,
      );
      setModalAction(() => async () => {
        await task.run(() =>
          data.classify({
            ids: [letter.id],
            decision: "normal",
            memo: letter.memo,
            riskSignal: letter.riskSignal,
            manualReview: true,
          }),
        );
        setModalOpen(false);
      });
      setModalOpen(true);
      return;
    }

    await task.run(() =>
      data.classify({
        ids: [letter.id],
        decision: newDecision,
        memo: letter.memo,
        riskSignal: letter.riskSignal,
        manualReview: true,
      }),
    );
  }

  // Handle bulk action: 회의 안건으로
  async function handleBulkRisk() {
    if (!activeIds.length) return;
    await task.run(() =>
      data.classify({
        ids: activeIds,
        decision: "risk",
        manualReview: true,
      }),
    );
    setSelected([]);
  }

  // Handle bulk action: 일반 편지로 확정
  async function handleBulkNormal() {
    if (!activeIds.length) return;

    const urgentCountInSelected = activeIds.filter((id) => {
      const l = letters.find((x) => x.id === id);
      return l && (isLetterUrgent(l) || l.analysis.kind === "risk");
    }).length;

    if (urgentCountInSelected > 0) {
      setModalTitle("고위험 의심 편지 일괄 확정 확인");
      setModalMessage(
        `선택한 편지 중 고위험 의심 편지가 ${urgentCountInSelected}통 포함되어 있습니다. 정말 일반 편지로 확정하시겠습니까?\n확정 시 우체부 앱에 즉시 등록됩니다.`,
      );
      setModalAction(() => async () => {
        await task.run(() =>
          data.classify({
            ids: activeIds,
            decision: "normal",
            manualReview: true,
          }),
        );
        setSelected([]);
        setModalOpen(false);
      });
      setModalOpen(true);
      return;
    }

    await task.run(() =>
      data.classify({
        ids: activeIds,
        decision: "normal",
        manualReview: true,
      }),
    );
    setSelected([]);
  }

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

      <TaskFeedback {...task} />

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
              setSelected([]);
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
              setSelected([]);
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
              setSelected([]);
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
              setSelected([]);
            }}
          >
            <img src={figmaTrashIcon} alt="" /> 폐기·미충족 {counts.discard}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "complete"}
            className={`folder-pill-tab ${tab === "complete" ? "active" : ""}`}
            onClick={() => {
              setTab("complete");
              setSelected([]);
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

      {/* 4. Bulk Action Bar */}
      {tab !== "discard" && activeIds.length > 0 && (
        <div
          className="folder-bulk-bar"
          role="region"
          aria-label="선택 편지 일괄 처리"
        >
          <div className="bulk-left">
            <span className="bulk-check-box" aria-hidden="true">
              <img src={checkIcon} alt="" width="12" height="12" />
            </span>
            <strong className="bulk-count-text">
              {activeIds.length}통 선택됨
            </strong>
          </div>
          <div className="bulk-actions">
            <button
              type="button"
              className="bulk-btn-outline"
              disabled={task.busy}
              onClick={handleBulkRisk}
            >
              고위험군으로 확정
            </button>
            <button
              type="button"
              className="bulk-btn-primary"
              disabled={task.busy}
              onClick={handleBulkNormal}
            >
              일반 편지로 확정 · 우체부 앱 등록
            </button>
          </div>
        </div>
      )}

      {/* 5. Letters Table */}
      <div className="folder-letters-table-wrap">
        <table className="folder-letters-table" aria-label="폴더 편지 목록">
          <thead>
            <tr>
              <th className="th-checkbox">
                {tab !== "discard" && selectables.length > 0 && (
                  <button
                    type="button"
                    className={`table-checkbox-btn ${isAllSelected ? "checked" : ""}`}
                    onClick={toggleAll}
                    aria-label={isAllSelected ? "전체 선택 해제" : "전체 선택"}
                  >
                    {isAllSelected && (
                      <img src={checkIcon} alt="" width="12" height="12" />
                    )}
                  </button>
                )}
              </th>
              <th className="th-code">인덱스</th>
              <th className="th-category">카테고리</th>
              <th className="th-ai">AI 판단</th>
              <th className="th-status">상태</th>
              <th className="th-classify">분류</th>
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
              const isDiscard = isLetterDiscarded(l);
              const isSelected = activeIds.includes(l.id);
              const canClassify = selectables.some((item) => item.id === l.id);

              const rowClassName = [
                "folder-letter-row",
                isUrgent ? "row-urgent" : "",
                isSelected ? "row-selected" : "",
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <tr
                  key={l.id}
                  className={rowClassName}
                  onClick={() =>
                    onOpenLetter(
                      l.id,
                      filteredLetters.map((item) => item.id),
                    )
                  }
                >
                  {/* 1. 체크박스 */}
                  <td
                    className="td-checkbox"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {!canClassify ? (
                      <span className="td-spacer-bar" aria-hidden="true" />
                    ) : (
                      <button
                        type="button"
                        className={`table-checkbox-btn ${isSelected ? "checked" : ""}`}
                        onClick={() => toggleSelect(l.id)}
                        aria-label={`편지 #${l.id} 선택`}
                        aria-pressed={isSelected}
                      >
                        {isSelected && (
                          <img src={checkIcon} alt="" width="12" height="12" />
                        )}
                      </button>
                    )}
                  </td>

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
                    ) : isDiscard ? (
                      <span className="chip-ai-discard">답장 미충족</span>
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

                  {/* 7. 분류 */}
                  <td
                    className="td-classify"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {tab === "discard" ? (
                      <button
                        type="button"
                        className="btn-view-original"
                        onClick={() =>
                          onOpenLetter(
                            l.id,
                            filteredLetters.map((item) => item.id),
                          )
                        }
                      >
                        원본 보기
                      </button>
                    ) : (
                      <div className="folder-classify-dropdown-wrap">
                        <select
                          className={`folder-classify-dropdown ${
                            !l.decision ? "unselected" : "selected"
                          }`}
                          value={l.decision || ""}
                          onChange={(e) => {
                            const val = e.target.value as
                              "normal" | "risk" | "discard";
                            if (val) handleClassifySingle(l, val);
                          }}
                          aria-label={`편지 #${l.id} 분류`}
                          disabled={task.busy || !canClassify}
                          title={
                            !canClassify
                              ? "분류가 완료되었거나 상세 검토가 필요합니다"
                              : undefined
                          }
                        >
                          <option value="" disabled hidden>
                            분류 선택
                          </option>
                          <option value="normal">
                            일반 편지 (우체부 앱 즉시 등록)
                          </option>
                          <option value="risk">고위험군</option>
                          <option value="discard">폐기</option>
                        </select>
                        <img
                          src={chevronDownIcon}
                          alt=""
                          className="classify-chevron-icon"
                          aria-hidden="true"
                        />
                      </div>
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

      {/* 6. Confirmation Modal */}
      {modalOpen && (
        <Modal title={modalTitle} onClose={() => setModalOpen(false)}>
          <div className="confirm-modal-body">
            <p className="modal-description">{modalMessage}</p>
            <div className="modal-actions-row">
              <Button onClick={() => setModalOpen(false)}>취소</Button>
              <Button
                variant="primary"
                disabled={task.busy}
                onClick={modalAction}
              >
                일반 편지로 확정
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
