import { apiMode } from "../prototype/api-mode";
import { shortCode } from "../../shared/code";
import { MvpAnalysisPanel } from "../prototype/MvpAnalysisPanel";
import { useEffect, useState } from "react";
import { navigate } from "../../app/router";
import { usePrototype, useTask } from "../prototype/PrototypeContext";
import { postmanLabel } from "../prototype/postman-identity";
import {
  analysisLabels,
  pending,
  priority,
  statusLabels,
} from "../prototype/model";
import type { Letter } from "../prototype/model";
import {
  canQuickLetter,
  quickLetterReasons,
} from "../prototype/review-routing";
import { QuickReviewCards } from "../prototype/QuickReviewCards";
import { ReviewModeTabs } from "../../shared/ui/ReviewModeTabs";
import type { ReviewMode } from "../../shared/ui/ReviewModeTabs";
import {
  Badge,
  Button,
  Card,
  Empty,
  Field,
  Modal,
  Select,
  Stats,
  Tabs,
  TaskFeedback,
  dateLabel,
} from "../../shared/ui/Primitives";
import { ocrLabels, aiLabels } from "../../shared/ui/ProcessingStatus";
import { PrototypeProcessingPanel } from "../prototype/PrototypeProcessingPanel";
import { AnalysisOverview } from "../../shared/ui/AnalysisOverview";
import { DocumentViewer } from "../../shared/ui/DocumentViewer";
import {
  mailboxes,
  mailboxPath,
  selectMailbox,
  staffClassification,
  replyProgress,
  replyProgressLabels,
  letterMetrics,
} from "./mailboxes";
import type { MailboxId } from "./mailboxes";
import { HeldLetterPanel } from "./HeldLetterPanel";
import { useIntake } from "../prototype/useIntake";
import {
  selectIntakeFolders,
  intakeMetrics,
  summarizeFolder,
  calculateIntakeKPIs,
} from "./folders";
import { IntakeFoldersTable } from "./IntakeFoldersTable";
import { IntakeLetterOverview } from "./IntakeLetterOverview";
import type { IntakeLetterList } from "./IntakeLetterOverview";
import { CompletedLettersPage } from "./CompletedLettersPage";
import { TrashLettersPage } from "./TrashLettersPage";
import { FolderLettersList } from "./FolderLettersList";
import { LetterReviewDetail } from "./LetterReviewDetail";
import alertIcon from "../../assets/icons/figma-alert.svg";
import mailIcon from "../../assets/icons/figma-mail.svg";
import trashIcon from "../../assets/icons/figma-trash.svg";
import clipIcon from "../../assets/icons/figma-clip.svg";
import checkIcon from "../../assets/icons/figma-tab-check.svg";
export function IncomingLettersPage({
  folderId,
  letterId,
  mailbox = "all",
  initialView,
  initialList,
}: {
  folderId?: string;
  letterId?: string;
  mailbox?: MailboxId;
  initialView?: "letters" | "folders";
  initialList?: IntakeLetterList;
}) {
  const { state, data } = usePrototype();
  const task = useTask();
  const intake = useIntake("letter");
  const [search, setSearch] = useState("");
  const [region, setRegion] = useState("");
  const [collector, setCollector] = useState("");
  const [sort, setSort] = useState("priority");
  const [view, setView] = useState(initialView ?? "letters");
  const [progress, setProgress] = useState("");
  const [classification, setClassification] = useState("");
  const [reviewMode, setReviewMode] = useState<ReviewMode>("quick");
  const [folderNavigation, setFolderNavigation] = useState<string[]>([]);
  const [showDiscardLog, setShowDiscardLog] = useState(false);
  const [folderTab, setFolderTab] = useState<"needs" | "complete">("needs");
  // A detail deep-link chooses its return queue; live analysis never switches tabs.
  useEffect(() => {
    const opened = state.letters.find((l) => l.id === letterId);
    if (mailbox === "review" && opened)
      setReviewMode(canQuickLetter(opened) ? "quick" : "detailed");
  }, [mailbox, letterId]);
  useEffect(() => {
    setSearch("");
    setRegion("");
    setCollector("");
    setProgress("");
    setClassification("");
    if (!folderId && mailbox === "all") setView(initialView ?? "letters");
  }, [folderId, mailbox, initialView]);
  const folder = state.folders.find((f) => f.id === folderId);
  const folderLetters = state.letters.filter(
    (l) =>
      !folderId || (mailbox === "all" && !!letterId) || l.folderId === folderId,
  );
  const box = mailboxes.find((m) => m.id === mailbox)!;
  const mailboxMatching = selectMailbox(folderLetters, mailbox, {
    search,
    region,
    progress,
    classification,
    sort,
  });
  const matching = collector
    ? mailboxMatching.filter(
        (letter) =>
          state.folders.find((item) => item.id === letter.folderId)
            ?.volunteer === collector,
      )
    : mailboxMatching;
  const quickCount = matching.filter(canQuickLetter).length;
  const filtered =
    mailbox === "review"
      ? matching.filter((l) =>
          reviewMode === "quick" ? canQuickLetter(l) : !canQuickLetter(l),
        )
      : matching;
  const showLetters = !!folder || view === "letters";
  const folders = selectIntakeFolders(state, mailbox, {
    search,
    region,
    progress,
    classification,
    sort,
  });
  const needsFolders = folders.filter((item) => item.classified < item.total);
  const completedFolders = folders.filter(
    (item) => item.total > 0 && item.classified === item.total,
  );
  const kpi = calculateIntakeKPIs(state.letters);
  const pendingDiscard = state.letters.filter(
    (letter) =>
      letter.status === "pending" &&
      (letter.analysis.kind === "unnecessary" ||
        letter.analysis.necessity === "unnecessary"),
  ).length;
  const regions = Array.from(
    new Set(state.folders.map((f) => f.region)),
  ).filter(Boolean);
  const collectorOptions = Array.from(
    new Map(
      state.folders.map((item) => [
        JSON.stringify([item.region, item.volunteer]),
        item,
      ]),
    ).values(),
  );
  const folderSummary =
    folder && summarizeFolder(folder, state.letters, state.inbox.folderIds);
  const l = folderLetters.find((l) => l.id === letterId);
  const navigation =
    initialList === "discarded" && l
      ? state.letters.filter(
          (item) => item.status === "discarded" && item.decision === "discard",
        )
      : folderId && folderNavigation.includes(letterId ?? "")
        ? folderNavigation.flatMap(
            (id) => folderLetters.find((item) => item.id === id) ?? [],
          )
        : mailbox === "all" && l
          ? matching.filter((item) => item.status === l.status)
          : l && !filtered.some((x) => x.id === l.id)
            ? matching
            : filtered;
  if (folderId && !folder)
    return (
      <Empty>
        폴더를 찾지 못했습니다.{" "}
        <Button onClick={() => navigate(mailboxPath(mailbox))}>목록으로</Button>
      </Empty>
    );
  if (
    letterId &&
    (!l ||
      (initialList === "discarded" &&
        (l.status !== "discarded" || l.decision !== "discard")))
  )
    return (
      <Empty>
        편지를 찾지 못했습니다.{" "}
        <Button
          onClick={() =>
            navigate(
              initialList === "discarded"
                ? "staff/discards"
                : mailboxPath(mailbox, folderId),
            )
          }
        >
          목록으로
        </Button>
      </Empty>
    );
  if (l)
    return (
      <LetterReviewDetail
        key={l.id}
        letter={l}
        scopeFolderId={mailbox === "all" ? undefined : folderId}
        reviewOnly={mailbox === "review"}
        trashView={initialList === "discarded"}
        onNextProcessed={(nextId) => {
          const target = data
            .getSnapshot()
            .letters.find((item) => item.id === nextId);
          if (target)
            navigate(
              initialList === "discarded"
                ? `staff/discards/letters/${encodeURIComponent(target.id)}`
                : mailboxPath(mailbox, target.folderId, target.id),
            );
        }}
        next={(offset) => {
          const index = navigation.findIndex((x) => x.id === l.id);
          const next = navigation[index + offset];
          if (next)
            navigate(
              initialList === "discarded"
                ? `staff/discards/letters/${encodeURIComponent(next.id)}`
                : mailboxPath(mailbox, next.folderId, next.id),
            );
        }}
        canPrevious={navigation.findIndex((x) => x.id === l.id) > 0}
        canNext={
          navigation.findIndex((x) => x.id === l.id) >= 0 &&
          navigation.findIndex((x) => x.id === l.id) < navigation.length - 1
        }
        position={navigation.findIndex((x) => x.id === l.id) + 1}
        total={navigation.length}
        onBack={() => {
          if (mailbox === "review")
            setReviewMode(canQuickLetter(l) ? "quick" : "detailed");
          navigate(
            initialList === "discarded"
              ? "staff/discards"
              : initialList === "complete"
                ? mailboxPath("records")
                : mailboxPath(
                    mailbox,
                    mailbox === "all" ? undefined : folderId,
                  ),
          );
        }}
      />
    );
  if (initialList === "complete" && !folderId)
    return (
      <CompletedLettersPage
        letters={state.letters}
        folders={state.folders}
        meetings={state.meetings}
      />
    );
  if (initialList === "discarded" && !folderId)
    return <TrashLettersPage letters={state.letters} folders={state.folders} />;
  if (folder && !letterId)
    return (
      <FolderLettersList
        folder={folder}
        letters={folderLetters}
        now={state.now}
        onBack={() => {
          navigate(mailboxPath(mailbox));
          setSearch("");
        }}
        onOpenLetter={(id, ids) => {
          setFolderNavigation(ids);
          navigate(mailboxPath(mailbox, folder.id, id));
        }}
      />
    );
  return (
    <>
      {!folder && mailbox === "all" ? (
        <header className="intake-page-header">
          <div className="header-titles">
            <h1 className="header-title">고민 편지 분류</h1>
            <p className="header-subtitle">
              분류가 필요한 편지 {kpi.pendingTotal}통
            </p>
          </div>
          <div className="header-toolbar">
            <select
              className={`intake-select intake-select-region ${collector ? "with-collector" : ""}`}
              aria-label="지역 · 수거자 선택"
              value={collector ? JSON.stringify([region, collector]) : region}
              onChange={(e) => {
                if (e.target.value.startsWith("[")) {
                  const [nextRegion, nextCollector] = JSON.parse(
                    e.target.value,
                  ) as [string, string];
                  setRegion(nextRegion);
                  setCollector(nextCollector);
                } else {
                  setRegion(e.target.value);
                  setCollector("");
                }
              }}
            >
              <option value="">지역 전체</option>
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
              {collectorOptions.map((item) => (
                <option
                  key={`${item.region}-${item.volunteer}`}
                  value={JSON.stringify([item.region, item.volunteer])}
                >
                  {item.region} · {item.volunteer}
                </option>
              ))}
            </select>
            {view === "folders" && (
              <select
                className="intake-select intake-select-sort"
                aria-label="정렬 선택"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option value="deadline">검토 기한 임박 순</option>
                <option value="urgent">우선 검토 많은 순</option>
                <option value="recent">최신 접수 순</option>
              </select>
            )}
            {intake.unseen > 0 && (
              <button
                type="button"
                className="intake-unseen-action"
                disabled={intake.busy}
                onClick={() => {
                  void intake.load();
                }}
              >
                새 접수 불러오기 (알림 {intake.unseen}건)
              </button>
            )}
          </div>
        </header>
      ) : (
        <header className="page-heading">
          <div>
            <p className="eyebrow">고민 편지 접수·분류 / {box.label}</p>
            <h1>
              {folder
                ? folder.region + " · " + dateLabel(folder.collectedAt)
                : box.label}
            </h1>
            <p className="muted">
              {folder ? folder.id + " · " : ""}
              {box.description}
            </p>
            {folder && folderSummary && (
              <p className="muted">
                수거 {dateLabel(folder.collectedAt)} · 업로드{" "}
                {dateLabel(folder.receivedAt)} · 봉사자 {folder.volunteer}{" "}
                (시연용) · 접수 {folderSummary.total}통 · 분류 완료{" "}
                {folderSummary.classified}통
              </p>
            )}
          </div>
          {folder ? (
            <Button
              onClick={() => {
                navigate(mailboxPath(mailbox));
                setSearch("");
              }}
            >
              접수 현황으로
            </Button>
          ) : mailbox === "reply" ? (
            <Button onClick={() => navigate("staff/assignments")}>
              우체부 선택 현황 (
              {
                state.letters.filter(
                  (l) => !!l.postmanId && l.decision === "normal",
                ).length
              }
              )
            </Button>
          ) : mailbox === "processing" ? (
            <div>
              <small>미확인 접수 묶음 {intake.unseen}개</small>
              <Button
                disabled={intake.busy}
                onClick={() => {
                  void intake.load();
                }}
              >
                새 접수 편지 불러오기
              </Button>
            </div>
          ) : null}
        </header>
      )}
      <TaskFeedback {...task} />
      <TaskFeedback {...intake} message="" />
      {intake.message && (
        <div className="notice" role="status">
          {intake.folders.length
            ? "새 접수 데이터를 확인했습니다. 편지 목록을 확인해 주세요."
            : "새 접수 데이터가 없습니다. 기존 목록은 유지됩니다."}
        </div>
      )}
      {!folder && mailbox === "all" ? (
        <div className="intake-kpi-grid" aria-label="고민 편지 현황 요약">
          {/* 미분류 우선 검토 현황 */}
          <div
            className={`intake-kpi-card intake-kpi-card-urgent ${kpi.urgent.total ? "has-items" : ""}`}
          >
            <div className="kpi-label">
              <img src={alertIcon} alt="" /> 우선 검토
            </div>
            <div className="kpi-value">{kpi.urgent.total}통</div>
            <div className="kpi-desc">
              고위험 의심 {kpi.urgent.riskCount} · 판독 불가{" "}
              {kpi.urgent.unreadableCount}
            </div>
          </div>

          {/* 2. 일반 편지 카드 */}
          <div
            className={`intake-kpi-card intake-kpi-card-normal ${kpi.normal.total ? "has-items" : ""}`}
          >
            <div className="kpi-label">
              <img src={mailIcon} alt="" /> 일반 편지
            </div>
            <div className="kpi-value">{kpi.normal.total}통</div>
            <div className="kpi-desc">AI 일반 판정 · 분류 필요</div>
          </div>
          <div
            className={`intake-kpi-card intake-kpi-card-discard ${pendingDiscard ? "has-items" : ""}`}
          >
            <div className="kpi-label">
              <img src={trashIcon} alt="" /> 폐기 추천
            </div>
            <div className="kpi-value">{pendingDiscard}통</div>
            <div className="kpi-desc">AI 답장 불필요 추천 · 분류 필요</div>
          </div>
        </div>
      ) : mailbox === "review" ? (
        <ReviewModeTabs
          value={reviewMode}
          onChange={setReviewMode}
          quick={quickCount}
          detailed={matching.length - quickCount}
        />
      ) : (
        <Stats
          items={
            !showLetters && mailbox === "all"
              ? intakeMetrics(state)
              : letterMetrics(folderLetters, mailbox, state.now)
          }
        />
      )}
      {!folder && mailbox !== "review" && mailbox !== "all" && (
        <Tabs
          value={view}
          onChange={(v) => setView(v as "letters" | "folders")}
          items={[
            { id: "folders", label: "접수 폴더" },
            { id: "letters", label: "편지 목록" },
          ]}
        />
      )}
      {!folder && mailbox === "all" && view === "folders" && (
        <div className="intake-list-heading">
          <div
            className="design-list-tabs"
            role="tablist"
            aria-label="폴더 분류 상태"
          >
            <button
              type="button"
              role="tab"
              aria-selected={folderTab === "needs"}
              className={folderTab === "needs" ? "active" : ""}
              onClick={() => setFolderTab("needs")}
            >
              <img src={clipIcon} alt="" /> 분류 필요 폴더 {needsFolders.length}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={folderTab === "complete"}
              className={folderTab === "complete" ? "active" : ""}
              onClick={() => setFolderTab("complete")}
            >
              <img src={checkIcon} alt="" /> 분류 완료 폴더{" "}
              {completedFolders.length}
            </button>
          </div>
          <h2>
            {folderTab === "needs"
              ? `분류가 필요한 폴더 ${needsFolders.length}개`
              : `분류가 완료된 폴더 ${completedFolders.length}개`}
          </h2>
        </div>
      )}
      {(showLetters || folder || mailbox !== "all") &&
        !(mailbox === "all" && !folder && view === "letters") && (
          <div className="toolbar">
            <Field label={showLetters ? "편지 검색" : "폴더 · 지역 검색"}>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  showLetters ? "편지·폴더 ID, 내용, 메모" : "폴더 · 지역 검색"
                }
              />
            </Field>
            {!folder && mailbox === "all" && !showLetters ? (
              <>
                <Select
                  label="지역"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                >
                  <option value="">지역 전체</option>
                  {regions.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </Select>
                <Select
                  label="정렬"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                >
                  <option value="deadline">자동 등록 임박 순</option>
                  <option value="urgent">우선 검토 많은 순</option>
                  <option value="recent">최신 접수 순</option>
                </Select>
              </>
            ) : (
              <>
                {mailbox === "reply" ? (
                  <Select
                    label="우체부 전달 상태"
                    value={progress}
                    onChange={(e) => setProgress(e.target.value)}
                  >
                    <option value="">전달 상태 전체</option>
                    {Object.entries(replyProgressLabels).map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <Select
                    label="직원 분류 상태"
                    value={classification}
                    onChange={(e) => setClassification(e.target.value)}
                  >
                    <option value="">분류 상태 전체</option>
                    <option value="pending">분류 미확정</option>
                    <option value="held">분류 보류</option>
                    <option value="normal">일반 확정</option>
                    <option value="risk">고위험군 확정</option>
                    <option value="discard">답장 불필요 확정</option>
                  </Select>
                )}
                <Select
                  label="정렬"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                >
                  <option value="deadline">
                    {showLetters ? "오래 기다린 순" : "자동 등록 임박 순"}
                  </option>
                  <option value="priority">우선 검토 순</option>
                  <option value="recent">최신 접수 순</option>
                </Select>
              </>
            )}
          </div>
        )}
      {mailbox === "records" && (
        <p className="notice">
          원 편지의 분류 종료 기록입니다.{" "}
          <a href="#/staff/replies/records">
            답장 검수 통과·처리 기록으로 이동
          </a>
        </p>
      )}
      {mailbox === "review" && reviewMode === "quick" ? (
        <QuickReviewCards
          target="letter"
          items={filtered}
          onDetail={(id) => {
            const l = state.letters.find((l) => l.id === id)!;
            navigate(mailboxPath(mailbox, l.folderId, id));
          }}
          onDetailed={() => setReviewMode("detailed")}
        />
      ) : mailbox === "all" && !folder && view === "letters" ? (
        <IntakeLetterOverview
          letters={filtered}
          folders={state.folders}
          initialList={initialList}
          sort={sort}
          onSort={setSort}
          onOpenCompleted={() => navigate(mailboxPath("records"))}
          onOpenTrash={() => navigate("staff/discards")}
          onOpenDiscardLog={() => setShowDiscardLog(true)}
          onOpen={(letter) =>
            navigate(mailboxPath("all", letter.folderId, letter.id))
          }
        />
      ) : showLetters ? (
        <>
          <div className="table-wrap">
            <table className="workflow-table">
              <thead>
                <tr>
                  <th>편지 코드</th>
                  <th>접수일 · 폴더</th>
                  <th>카테고리</th>
                  <th>AI 사전 분석</th>
                  <th>직원 분류 상태</th>
                  {mailbox === "reply" && <th>우체부 전달 상태</th>}
                  <th>상세 보기</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <strong>{shortCode(l.id)}</strong>
                      {!state.inbox.folderIds.includes(l.folderId) && (
                        <small>새 접수</small>
                      )}
                    </td>
                    <td>
                      {dateLabel(l.receivedAt)}
                      <small>{shortCode(l.folderId)}</small>
                    </td>
                    <td>{l.category}</td>
                    <td>
                      <AnalysisOverview
                        job={l.processing}
                        purpose="사전 분석"
                        result={analysisLabels[l.analysis.kind]}
                        attention={priority(l)}
                      />
                      {mailbox === "review" && reviewMode === "detailed" && (
                        <small>{quickLetterReasons(l).join(" · ")}</small>
                      )}
                      {folder && (
                        <small>
                          {ocrLabels[l.processing.ocrStatus]} ·{" "}
                          {aiLabels[l.processing.aiStatus]}
                        </small>
                      )}
                    </td>
                    <td>
                      <Badge tone={l.status === "held" ? "warning" : "neutral"}>
                        {staffClassification(l)}
                      </Badge>
                      {l.status === "held" && (
                        <small className="cell-note" title={l.holdReason}>
                          {l.holdReason || "이전 보류 사유 기록 없음"}
                          {l.heldAt && " · " + dateLabel(l.heldAt)}
                        </small>
                      )}
                    </td>
                    {mailbox === "reply" && (
                      <td>
                        {replyProgress(l)}
                        {l.postmanId && (
                          <small>{postmanLabel(l.postmanId)}</small>
                        )}
                      </td>
                    )}
                    <td>
                      <Button
                        onClick={() =>
                          navigate(mailboxPath(mailbox, l.folderId, l.id))
                        }
                      >
                        편지 열기
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!filtered.length && <Empty>조건에 맞는 편지가 없습니다.</Empty>}
          </div>
        </>
      ) : (
        <IntakeFoldersTable
          folders={folderTab === "needs" ? needsFolders : completedFolders}
          onOpen={(id) => navigate(mailboxPath(mailbox, id))}
        />
      )}
      {showDiscardLog && (
        <Modal
          title="휴지통 기록 (읽기 전용)"
          onClose={() => setShowDiscardLog(false)}
        >
          <div className="discard-log-wrap">
            <p className="notice">
              직원이 답장 불필요로 확정한 편지만 보여줍니다. AI 추천만으로
              휴지통에 들어가지 않습니다.
            </p>
            <div className="table-wrap">
              <table className="workflow-table">
                <thead>
                  <tr>
                    <th>편지 코드</th>
                    <th>접수일 · 지역</th>
                    <th>사전 분석 결과</th>
                    <th>판단 근거</th>
                    <th>내용 미리보기</th>
                  </tr>
                </thead>
                <tbody>
                  {kpi.discard.letters.map((letter) => (
                    <tr key={letter.id}>
                      <td>
                        <strong>{shortCode(letter.id)}</strong>
                      </td>
                      <td>
                        {dateLabel(letter.receivedAt)}
                        <small>
                          {letter.region} · {shortCode(letter.folderId)}
                        </small>
                      </td>
                      <td>
                        <Badge tone="warning">답장 미충족</Badge>
                      </td>
                      <td>
                        {letter.analysis.evidence?.length
                          ? letter.analysis.evidence.join(" · ")
                          : "고민 상담 내용 불충족"}
                      </td>
                      <td>
                        <span
                          className="discard-text-preview"
                          title={letter.text}
                        >
                          {letter.text
                            ? letter.text.slice(0, 35) + "..."
                            : "(작성 내용 없음)"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!kpi.discard.letters.length && (
                <Empty>휴지통에 보관된 편지가 없습니다.</Empty>
              )}
            </div>
            <div
              style={{
                marginTop: "1.5rem",
                display: "flex",
                justifyContent: "flex-end",
              }}
            >
              <Button onClick={() => setShowDiscardLog(false)}>닫기</Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
export function LegacyLetterDetail({
  letter: l,
  next,
  canPrevious,
  canNext,
  onBack,
}: {
  letter: Letter;
  next: (offset: number) => void;
  canPrevious: boolean;
  canNext: boolean;
  onBack: () => void;
}) {
  const { state, data } = usePrototype();
  const task = useTask();
  const [memo, setMemo] = useState(l.memo);
  // The hold editor persists separately while this classification form is disabled.
  // Keep its saved memo when resuming in the same detail route.
  useEffect(() => {
    if (l.status === "held") setMemo(l.memo);
  }, [l.status, l.memo]);
  const [risk, setRisk] = useState(l.riskSignal);
  const [keywords, setKeywords] = useState<string[]>(l.keywords ?? []);
  const [keywordInput, setKeywordInput] = useState("");
  const [decision, setDecision] = useState<"normal" | "risk" | "discard" | "">(
    "",
  );
  const [confirm, setConfirm] = useState(false);
  const [holding, setHolding] = useState(false);
  const [holdReason, setHoldReason] = useState("");
  const unreadable =
    l.processing.ocrStatus === "unreadable" ||
    l.processing.ocrStatus === "failed" ||
    l.analysis.kind === "unreadable";
  const direct = unreadable || l.processing.aiStatus !== "completed";
  const [manualReview, setManualReview] = useState(false);
  async function classify(value: "normal" | "risk" | "discard" | "hold") {
    if (
      await task.run(() =>
        data.classify({
          ids: [l.id],
          decision: value,
          keywords,
          memo,
          riskSignal: risk,
          manualReview,
          holdReason,
        }),
      )
    ) {
      setConfirm(false);
      setHolding(false);
      if (canNext) next(1);
      else onBack();
    }
  }
  return (
    <div className="letter-detail">
      <nav className="folder-breadcrumb">
        <button className="breadcrumb-link" onClick={onBack}>
          고민 편지 분류 · 폴더 편지 목록
        </button>
        <span> › </span>
        <span>{l.id}</span>
      </nav>
      <header className="page-heading">
        <div>
          <h1>{l.id}</h1>
          <p>
            {l.region} · {dateLabel(l.receivedAt)}{" "}
            <Badge>{statusLabels[l.status]}</Badge>
          </p>
        </div>
        <div className="row">
          <Button disabled={!canPrevious} onClick={() => next(-1)}>
            이전 편지
          </Button>
          <Button disabled={!canNext} onClick={() => next(1)}>
            다음 편지
          </Button>
        </div>
      </header>
      <TaskFeedback {...task} />
      {l.status === "held" && (
        <HeldLetterPanel key={`${l.id}-held`} letter={l} />
      )}
      <MvpAnalysisPanel id={l.id} />
      <div className="detail-grid">
        <Card>
          <DocumentViewer
            pages={l.pages}
            text={l.text}
            unreadable={unreadable}
            evidence={[]}
          />
        </Card>
        <Card>
          <h2>
            {unreadable
              ? "직원 판독 · 판독 불가"
              : apiMode()
                ? "AI 사전 분석"
                : "AI 사전 분석 (합성)"}
          </h2>
          <PrototypeProcessingPanel
            job={l.processing}
            target="letter"
            id={l.id}
          />
          <p className="notice">
            {apiMode()
              ? "임시 가이드에 따른 추천입니다. 직원이 최종 판단합니다."
              : "AI 추천과 신뢰도는 준비된 가상 값입니다. 직원이 최종 판단합니다."}
          </p>
          <h3
            className={
              l.analysis.kind === "risk"
                ? "detail-ai-result risk"
                : "detail-ai-result"
            }
          >
            {analysisLabels[l.analysis.kind]}{" "}
            {l.analysis.confidence !== null
              ? ` · 신뢰도 ${l.analysis.confidence}%`
              : " · 검증된 신뢰도 없음"}
          </h3>
          <p className="notice">
            답장 필요성 검토 추천:{" "}
            {l.analysis.necessity === "unnecessary"
              ? "답장 불필요 가능성 · 직원 확인 필요"
              : l.analysis.necessity === "unknown"
                ? "판단 불가 · 직접 확인 필요"
                : "답장 필요 가능성"}
            . 고위험 신호와 별도 항목입니다.
          </p>
          {l.analysis.riskSignals.map((x) => (
            <p key={x}>{x}</p>
          ))}
          {l.analysis.evidence.length > 0 && <h3>근거 문장</h3>}
          {l.analysis.evidence.map((e) => (
            <blockquote key={e}>{e}</blockquote>
          ))}
          <fieldset disabled={!pending(l) || task.busy}>
            <h3>
              {unreadable
                ? "카테고리 · 직접 입력"
                : "카테고리 · AI 추천, 수정 가능"}
            </h3>
            <div className="row">
              {keywords.map((word) => (
                <button
                  type="button"
                  className="chip-category"
                  key={word}
                  onClick={() =>
                    setKeywords(keywords.filter((x) => x !== word))
                  }
                  aria-label={`${word} 삭제`}
                >
                  {word} ×
                </button>
              ))}
            </div>
            <Field label="카테고리 추가 (최대 5개)">
              <input
                value={keywordInput}
                maxLength={30}
                onChange={(e) => setKeywordInput(e.target.value)}
              />
            </Field>
            <Button
              disabled={
                !keywordInput.trim() ||
                keywords.length >= 5 ||
                keywords.includes(keywordInput.trim())
              }
              onClick={() => {
                setKeywords([...keywords, keywordInput.trim()]);
                setKeywordInput("");
              }}
            >
              추가
            </Button>
            {direct && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={manualReview}
                  onChange={(e) => setManualReview(e.target.checked)}
                />
                분석 결과와 별개로 사본을 직접 확인했어요
              </label>
            )}
            {direct && (
              <Select
                label="고위험 신호 · 직접 확인 필수"
                value={risk}
                onChange={(e) => setRisk(e.target.value)}
              >
                <option value="">선택해 주세요</option>
                {["없음", "있음", "모르겠음"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </Select>
            )}
            <Field label="직원 메모">
              <textarea
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
              />
            </Field>
            <fieldset className="field">
              <legend>최종 분류</legend>
              <div className="choice-grid">
                {(
                  [
                    ["risk", "고위험군 · 회의 안건"],
                    ["normal", "일반 · 우체부 공개"],
                    ["discard", "답장 불필요 · 직원 확정"],
                  ] as const
                ).map(([id, label]) => (
                  <label
                    className={`choice ${decision === id ? "chosen" : ""}`}
                    key={id}
                  >
                    <input
                      type="radio"
                      name="classification"
                      value={id}
                      checked={decision === id}
                      onChange={() => setDecision(id)}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="row">
              <Button
                onClick={() => {
                  setDecision("risk");
                  setConfirm(true);
                }}
              >
                보류 · 회의 안건
              </Button>
              <Button
                variant="primary"
                disabled={
                  !decision ||
                  (unreadable && !keywords.length) ||
                  (direct && (!risk || !manualReview))
                }
                onClick={() => setConfirm(true)}
              >
                분류 확정 · 다음 편지 →
              </Button>
            </div>
          </fieldset>
          {!pending(l) && (
            <p className="notice">
              {l.status === "held"
                ? "보류 중입니다. 위에서 보류를 해제한 뒤 최종 분류해 주세요."
                : "이 편지는 이미 처리되어 읽기 전용입니다."}
            </p>
          )}
          {l.reviewResumedAt && (
            <p className="notice">
              보류 해제 {dateLabel(l.reviewResumedAt)} · 분석과 별개로 직원
              검토를 재개했습니다.
            </p>
          )}
          <h3>연결된 답장 · 원 편지 {l.id}</h3>
          {state.replies
            .filter((r) => r.letterId === l.id)
            .map((r) => (
              <p key={r.id}>
                <a href={`#/staff/replies/${r.id}`}>{r.id}</a> ·{" "}
                {postmanLabel(r.postmanId)} · {statusLabels[r.status]} · v
                {r.version}
                <small>
                  {dateLabel(r.submittedAt)} · 이전 제출{" "}
                  {r.previousVersions.length}건 · 처리 이력 {r.history.length}건
                </small>
              </p>
            ))}
          {!state.replies.some((r) => r.letterId === l.id) && (
            <p className="muted">연결된 답장이 없습니다.</p>
          )}
          <details>
            <summary>분류·처리 이력 {l.history.length}건</summary>
            {l.history.map((h, i) => (
              <p key={i}>
                {dateLabel(h.at)} · {h.action} · {postmanLabel(h.actor)}
                <small>{h.note}</small>
              </p>
            ))}
          </details>
        </Card>
      </div>
      {holding && (
        <Modal
          title="편지를 보류할까요?"
          onClose={() => {
            if (!task.busy) setHolding(false);
          }}
        >
          <p>
            보류 사유를 남겨 주세요. 직원이 명시적으로 해제하기 전까지
            우체부에게 전달되지 않습니다.
          </p>
          <Field label="보류 사유">
            <textarea
              value={holdReason}
              onChange={(e) => setHoldReason(e.target.value)}
            />
          </Field>
          <TaskFeedback {...task} />
          <Button
            variant="primary"
            disabled={task.busy || !holdReason.trim()}
            onClick={() => {
              void classify("hold");
            }}
          >
            보류 저장
          </Button>
        </Modal>
      )}
      {confirm && decision && (
        <Modal
          title="직원 분류를 확정할까요?"
          onClose={() => {
            if (!task.busy) setConfirm(false);
          }}
        >
          <p>
            {decision === "normal"
              ? "우체부 선택 목록에 즉시 공개됩니다."
              : decision === "risk"
                ? "고위험군 회의 안건에 추가됩니다."
                : "직원의 답장 불필요 결정으로 기록합니다. 사본·이력은 유지하며 물리 삭제하지 않습니다."}
          </p>
          <TaskFeedback {...task} />
          <Button
            variant="primary"
            disabled={task.busy}
            onClick={() => {
              void classify(decision);
            }}
          >
            최종 확정
          </Button>
        </Modal>
      )}
    </div>
  );
}
