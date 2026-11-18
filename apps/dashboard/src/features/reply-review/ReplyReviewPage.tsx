import { apiMode } from "../prototype/api-mode";
import { shortCode } from "../../shared/code";
import { mvpGuidelineItems } from "../prototype/mvp-guidelines";
import { MvpAnalysisPanel } from "../prototype/MvpAnalysisPanel";
import { useEffect, useState } from "react";
import { navigate } from "../../app/router";
import { usePrototype, useTask } from "../prototype/PrototypeContext";
import {
  guidelineItems as mockGuidelineItems,
  revisionOptions,
} from "../prototype/fixtures";
import { analysisLabels, statusLabels } from "../prototype/model";
import type { Letter, Reply, ReviewConfirmation } from "../prototype/model";
import {
  canQuickReply,
  quickReplyReasons,
  reviewStamp,
} from "../prototype/review-routing";
import { QuickReviewCards } from "../prototype/QuickReviewCards";
import { ReviewModeTabs } from "../../shared/ui/ReviewModeTabs";
import type { ReviewMode } from "../../shared/ui/ReviewModeTabs";
import {
  requiresRevisionMessage,
  revisionRequestError,
} from "../prototype/revision-feedback";
import {
  Badge,
  Button,
  Card,
  Empty,
  Field,
  Modal,
  Select,
  Stats,
  TaskFeedback,
  dateLabel,
} from "../../shared/ui/Primitives";
import { DocumentViewer } from "../../shared/ui/DocumentViewer";
import { aiLabels, ocrLabels } from "../../shared/ui/ProcessingStatus";
import { PrototypeProcessingPanel } from "../prototype/PrototypeProcessingPanel";
import { AdvancedFilters } from "../../shared/ui/AdvancedFilters";
import { AnalysisOverview } from "../../shared/ui/AnalysisOverview";
import {
  replyMailboxes,
  replyMailboxPath,
  replyMetrics,
  selectReplies,
  feedbackDecisions,
} from "./mailboxes";
import type { ReplyMailboxId } from "./mailboxes";
import { useIntake } from "../prototype/useIntake";
import { ReplyReviewList } from "./ReplyReviewList";
import { ReplyReviewDetail } from "./ReplyReviewDetail";
export function ReplyReviewPage({
  replyId,
  mailbox = "intake",
}: {
  replyId?: string;
  mailbox?: ReplyMailboxId;
}) {
  const { state, data } = usePrototype();
  const task = useTask();
  const intake = useIntake("reply");
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState(
    mailbox === "review" ? "priority" : "recent",
  );
  const [ocr, setOcr] = useState("");
  const [ai, setAi] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [bulk, setBulk] = useState(false);
  const [reviewMode, setReviewMode] = useState<ReviewMode>("quick");
  const [bulkReviewed, setBulkReviewed] = useState(false);
  const [bulkIds, setBulkIds] = useState<string[]>([]);
  const [bulkProofs, setBulkProofs] = useState<
    Record<string, ReviewConfirmation>
  >({});
  useEffect(() => {
    const opened = state.replies.find((r) => r.id === replyId);
    if (mailbox === "review" && opened)
      setReviewMode(canQuickReply(opened) ? "quick" : "detailed");
  }, [mailbox, replyId]);
  const box = replyMailboxes.find((m) => m.id === mailbox)!;
  const matching = selectReplies(state.replies, mailbox, {
    search,
    status,
    sort,
    recommendation: filter,
    ocr,
    ai,
  });
  const quickCount = matching.filter(canQuickReply).length;
  const replies =
    mailbox === "review"
      ? selectReplies(state.replies, "intake", { sort })
          .filter((r) => r.status === "review" || r.status === "shipping")
          .sort((a, b) => {
            const rank = (r: Reply) =>
              r.status === "shipping"
                ? 4
                : r.recommendation === "unreadable" ||
                    ["failed", "unreadable"].includes(r.processing.ocrStatus)
                  ? 0
                  : r.recommendation === "rewrite"
                    ? 1
                    : r.recommendation === "pass"
                      ? 2
                      : 3;
            return rank(a) - rank(b);
          })
      : matching;
  const reply = state.replies.find((r) => r.id === replyId);
  const navigation =
    reply && !replies.some((r) => r.id === reply.id) ? matching : replies;
  const selectable = replies.filter(canQuickReply);
  const ids = selected.filter((id) => selectable.some((r) => r.id === id));
  const bulkValid =
    !!bulkIds.length &&
    bulkIds.every((id) => {
      const r = state.replies.find((r) => r.id === id);
      return (
        !!r && canQuickReply(r) && reviewStamp(r) === bulkProofs[id]?.stamp
      );
    });
  function openBulk() {
    setBulkIds([...ids]);
    setBulkReviewed(false);
    setBulkProofs(
      Object.fromEntries(
        ids.map((id) => [
          id,
          {
            stamp: reviewStamp(state.replies.find((r) => r.id === id)!),
            confirmed: false,
          },
        ]),
      ),
    );
    setBulk(true);
  }
  if (replyId && !reply)
    return (
      <Empty>
        답장을 찾지 못했습니다.{" "}
        <Button onClick={() => navigate(replyMailboxPath(mailbox))}>
          목록으로
        </Button>
      </Empty>
    );
  if (reply)
    return (
      <ReplyReviewDetail
        key={reply.id + "/" + reply.version}
        reply={reply}
        letter={state.letters.find((l) => l.id === reply.letterId)!}
        onProcessed={() => {
          const candidates = selectReplies(state.replies, "review", {
            sort: "priority",
          }).filter((r) => r.id !== reply.id);
          const nextReply =
            candidates.find((r) => r.recommendation !== "pass") ??
            candidates[0];
          navigate(
            nextReply
              ? replyMailboxPath(mailbox, nextReply.id)
              : replyMailboxPath(mailbox),
          );
        }}
        onBack={() => {
          if (mailbox === "review")
            setReviewMode(canQuickReply(reply) ? "quick" : "detailed");
          navigate(replyMailboxPath(mailbox));
        }}
        next={(offset) => {
          const index = navigation.findIndex((r) => r.id === reply.id);
          const next = navigation[index + offset];
          if (next) navigate(replyMailboxPath(mailbox, next.id));
        }}
        previous={navigation.findIndex((r) => r.id === reply.id) > 0}
        following={
          navigation.findIndex((r) => r.id === reply.id) >= 0 &&
          navigation.findIndex((r) => r.id === reply.id) < navigation.length - 1
        }
      />
    );
  return (
    <>
      {mailbox === "review" && (
        <ReplyReviewList
          replies={replies}
          selected={ids}
          onSelect={setSelected}
          onOpen={(id) => navigate(replyMailboxPath(mailbox, id))}
          onBulk={openBulk}
          sort={sort}
          onSort={setSort}
        />
      )}
      {Boolean(mailbox !== "review") && (
        <>
          <header className="page-heading">
            <div>
              <p className="eyebrow">답장 접수·검수 / {box.label}</p>
              <h1>{box.label}</h1>
              <p className="muted">{box.description}</p>
            </div>
            {mailbox === "intake" && (
              <div>
                <small>미확인 답장·수정본 {intake.unseen}통</small>
                <Button
                  disabled={intake.busy}
                  onClick={() => {
                    void intake.load();
                  }}
                >
                  새 답장 불러오기
                </Button>
              </div>
            )}
          </header>
          <TaskFeedback {...task} />
          <TaskFeedback {...intake} message="" />
          {intake.message && (
            <div className="notice" role="status">
              {intake.replies.length ? (
                <>
                  새 답장·수정본 {intake.replies.length}통을 확인했습니다.{" "}
                  {intake.replies.map((r) => (
                    <a
                      className="intake-link"
                      key={r.id}
                      href={"#/" + replyMailboxPath("intake", r.id)}
                    >
                      {shortCode(r.id) + " · v" + r.version}
                    </a>
                  ))}
                </>
              ) : (
                "새 답장이나 수정본이 없습니다. 기존 목록은 유지됩니다."
              )}
            </div>
          )}
          {mailbox === "review" ? (
            <ReviewModeTabs
              value={reviewMode}
              onChange={setReviewMode}
              quick={quickCount}
              detailed={matching.length - quickCount}
            />
          ) : (
            <Stats items={replyMetrics(state.replies, mailbox)} />
          )}
          <div className="toolbar">
            <Field label="답장 검색">
              <input
                type="search"
                placeholder="원 편지·답장 코드 또는 우체부"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </Field>
            {mailbox !== "records" && (
              <Select
                label="답장 상태"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">답장 상태 전체</option>
                <option value="processing">OCR·AI 검수 대기·진행</option>
                <option value="direct">직원 직접 확인 필요</option>
                <option value="ready">AI 검수 완료 · 직원 대기</option>
                <option value="review">직원 검수 미확정</option>
                <option value="revision">수정 요청</option>
                <option value="rejected">반려</option>
                <option value="shipping">검수 통과 · 발송 대기</option>
              </Select>
            )}
            <Select
              label="답장 정렬"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="priority">우선 검수 순</option>
              <option value="recent">최근 제출 순</option>
              <option value="oldest">오래 기다린 순</option>
            </Select>
          </div>
          <AdvancedFilters active={[filter, ocr, ai].filter(Boolean).length}>
            <Select
              label="AI 답장 검수 결과"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">결과 전체</option>
              {(["unreadable", "rewrite", "pass", "analyzing"] as const).map(
                (k) => (
                  <option key={k} value={k}>
                    {analysisLabels[k]}
                  </option>
                ),
              )}
            </Select>
            <Select
              label="답장 OCR 상태"
              value={ocr}
              onChange={(e) => setOcr(e.target.value)}
            >
              <option value="">OCR 전체</option>
              {Object.entries(ocrLabels).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </Select>
            <Select
              label="AI 답장 검수 상태"
              value={ai}
              onChange={(e) => setAi(e.target.value)}
            >
              <option value="">AI 검수 전체</option>
              {Object.entries(aiLabels).map(([id, label]) => (
                <option key={id} value={id}>
                  {label
                    .replace("분석", "답장 검수")
                    .replace("판단", "답장 검수")}
                </option>
              ))}
            </Select>
            <Button
              onClick={() => {
                setSearch("");
                setFilter("");
                setStatus("");
                setOcr("");
                setAi("");
              }}
            >
              필터 초기화
            </Button>
          </AdvancedFilters>
          {!!ids.length && (
            <div className="selection-bar">
              <strong>{ids.length}통 선택됨</strong>
              <Button variant="primary" onClick={openBulk}>
                통과 추천 일괄 통과
              </Button>
            </div>
          )}
          {mailbox === "review" && reviewMode === "quick" ? (
            <QuickReviewCards
              target="reply"
              items={replies}
              onDetail={(id) => navigate(replyMailboxPath(mailbox, id))}
              onDetailed={() => setReviewMode("detailed")}
            />
          ) : (
            <div className="table-wrap">
              <table className="workflow-table">
                <thead>
                  <tr>
                    <th className="selection-column">
                      <input
                        aria-label="통과 추천 전체 선택"
                        type="checkbox"
                        checked={
                          !!selectable.length &&
                          ids.length === selectable.length
                        }
                        onChange={(e) =>
                          setSelected(
                            e.target.checked ? selectable.map((r) => r.id) : [],
                          )
                        }
                      />
                    </th>
                    <th>원 고민 편지 코드</th>
                    <th>우체부</th>
                    <th>답장 제출일</th>
                    <th>AI 답장 검수</th>
                    <th>직원 최종 결정</th>
                    <th>상세 보기</th>
                  </tr>
                </thead>
                <tbody>
                  {replies.map((r) => (
                    <tr key={r.id}>
                      <td>
                        {canQuickReply(r) && (
                          <input
                            aria-label={r.id + " 선택"}
                            type="checkbox"
                            checked={ids.includes(r.id)}
                            onChange={(e) =>
                              setSelected(
                                e.target.checked
                                  ? [...selected, r.id]
                                  : selected.filter((id) => id !== r.id),
                              )
                            }
                          />
                        )}
                      </td>
                      <td>
                        <strong>{shortCode(r.letterId)}</strong>
                        {r.version > (state.inbox.replyVersions[r.id] ?? 0) && (
                          <small>
                            {r.version > 1 ? "새 수정본" : "새 답장 접수"}
                          </small>
                        )}
                        <small>{shortCode(r.id) + " · v" + r.version}</small>
                      </td>
                      <td>{r.postmanId}</td>
                      <td>{dateLabel(r.submittedAt)}</td>
                      <td>
                        <AnalysisOverview
                          job={r.processing}
                          purpose="답장 검수"
                          result={analysisLabels[r.recommendation]}
                          attention={["unreadable", "rewrite"].includes(
                            r.recommendation,
                          )}
                        />
                        {mailbox === "review" && reviewMode === "detailed" && (
                          <small>{quickReplyReasons(r).join(" · ")}</small>
                        )}
                      </td>
                      <td>
                        <Badge
                          tone={
                            r.status === "shipping"
                              ? "success"
                              : r.status === "review"
                                ? "neutral"
                                : "warning"
                          }
                        >
                          {r.status === "review"
                            ? "직원 검수 미확정"
                            : r.status === "shipping"
                              ? "직원 통과 · 발송 대기"
                              : statusLabels[r.status]}
                        </Badge>
                        {mailbox === "feedback" && (
                          <small className="cell-note">
                            {feedbackDecisions(r)
                              .map(
                                (v) =>
                                  "v" +
                                  v.version +
                                  " " +
                                  statusLabels[v.status],
                              )
                              .join(" · ")}
                          </small>
                        )}
                      </td>
                      <td>
                        <Button
                          onClick={() =>
                            navigate(replyMailboxPath(mailbox, r.id))
                          }
                        >
                          검수 상세
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!replies.length && <Empty>조건에 맞는 답장이 없습니다.</Empty>}
            </div>
          )}
        </>
      )}
      {bulk && (
        <Modal
          title="선택한 답장을 일괄 통과할까요?"
          onClose={() => {
            if (!task.busy) setBulk(false);
          }}
        >
          <p>
            {bulkIds.length}통이 직원의 검수 통과로 발송 대기에 들어갑니다. 실제
            발송은 하지 않습니다.
          </p>
          <label className="check">
            <input
              type="checkbox"
              aria-label="선택 답장 사본과 근거 직접 확인"
              checked={bulkReviewed}
              onChange={(e) => setBulkReviewed(e.target.checked)}
            />
            선택한 모든 답장의 사본과 판단 근거를 직접 확인했습니다.
          </label>
          {!bulkValid && (
            <p role="alert">
              상태나 분석 결과가 바뀌었습니다. 최신 답장을 다시 확인해 주세요.
            </p>
          )}
          <TaskFeedback {...task} />
          <Button
            variant="primary"
            disabled={task.busy || !bulkValid || !bulkReviewed}
            onClick={async () => {
              if (
                await task.run(() =>
                  data.reviewReply({
                    ids: bulkIds,
                    decision: "pass",
                    memo: "통과 추천 일괄 확인",
                    issues: [],
                    message: "",
                    evaluation: [],
                    versions: Object.fromEntries(
                      state.replies
                        .filter((r) => bulkIds.includes(r.id))
                        .map((r) => [r.id, r.version]),
                    ),
                    quickReview: Object.fromEntries(
                      bulkIds.map((id) => [
                        id,
                        { ...bulkProofs[id], confirmed: bulkReviewed },
                      ]),
                    ),
                  }),
                )
              ) {
                setBulk(false);
                setSelected([]);
              }
            }}
          >
            일괄 통과 확정
          </Button>
        </Modal>
      )}
    </>
  );
}
export function LegacyReplyDetail({
  reply: r,
  letter: l,
  onBack,
  next,
  previous,
  following,
}: {
  reply: Reply;
  letter: Letter;
  onBack: () => void;
  next: (offset: number) => void;
  previous: boolean;
  following: boolean;
}) {
  const { data } = usePrototype();
  const task = useTask();
  const [memo, setMemo] = useState(r.memo);
  const [decision, setDecision] = useState<"pass" | "revision" | "reject" | "">(
    "",
  );
  const [modal, setModal] = useState(false);
  const [issues, setIssues] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [evaluation, setEvaluation] = useState<(boolean | undefined)[]>(
    Array(4).fill(undefined),
  );
  const unreadable =
    r.processing.ocrStatus === "unreadable" ||
    r.processing.ocrStatus === "failed";
  const direct = r.processing.aiStatus !== "completed";
  const [manualReview, setManualReview] = useState(false);
  const manualMode = unreadable || manualReview;
  const editable = r.status === "review";
  const evaluated =
    (!direct || manualReview) &&
    (!manualMode || evaluation.every((v) => v !== undefined));
  async function review() {
    if (
      decision &&
      (await task.run(() =>
        data.reviewReply({
          ids: [r.id],
          decision,
          memo,
          issues,
          message,
          evaluation: manualMode ? (evaluation as boolean[]) : [],
          manualReview,
          versions: { [r.id]: r.version },
        }),
      ))
    ) {
      setModal(false);
    }
  }
  return (
    <>
      <header className="page-heading">
        <div>
          <Button onClick={onBack}>← 답장 목록</Button>
          <h1>{r.letterId} 답장</h1>
          <p>
            {r.postmanId} · {dateLabel(r.submittedAt)} · v{r.version}{" "}
            <Badge>{statusLabels[r.status]}</Badge>
          </p>
        </div>
        <div className="row">
          <Button disabled={!previous} onClick={() => next(-1)}>
            이전 답장
          </Button>
          <Button disabled={!following} onClick={() => next(1)}>
            다음 답장
          </Button>
        </div>
      </header>
      <TaskFeedback {...task} />
      <div className="detail-grid">
        <Card>
          <MvpAnalysisPanel id={r.id} />
          <DocumentViewer
            pages={r.pages}
            text={r.text}
            title="답장 사본"
            original={{ pages: l.pages, text: l.text }}
            evidence={r.evidence}
            unreadable={unreadable}
          />
        </Card>
        <Card>
          <h2>
            {unreadable
              ? "W-09 · 직원 직접 판독"
              : apiMode()
                ? "W-08 · 임시 가이드 검수 결과"
                : "W-08 · AI 검수 결과 (합성)"}
          </h2>
          <PrototypeProcessingPanel
            job={r.processing}
            target="reply"
            id={r.id}
            canRetry={r.status === "review"}
          />
          <p className="notice">
            {apiMode()
              ? "임시 기준에 따른 검토 추천입니다. 항목별 결과·원문 근거는 처리 결과에서 확인하세요. QR·RAG는 검사하지 않습니다."
              : "AI 추천·신뢰도·RAG는 시연용 합성 정보입니다. 실제 운영 가이드와 분석 결과가 아닙니다."}
          </p>
          <h3>
            {r.processing.aiStatus === "completed"
              ? analysisLabels[r.recommendation]
              : aiLabels[r.processing.aiStatus]}{" "}
            {r.confidence !== null
              ? `${r.confidence}%`
              : " · 검증된 신뢰도 없음"}
          </h3>
          {direct && (
            <label className="check">
              <input
                type="checkbox"
                checked={manualReview}
                disabled={!editable}
                onChange={(e) => setManualReview(e.target.checked)}
              />
              가상 분석과 별개로 사본을 직접 확인했어요
            </label>
          )}
          {direct && !manualMode ? (
            <p className="muted">
              모의 분석 중에는 평가·근거를 표시하지 않습니다.
            </p>
          ) : manualMode ? (
            <fieldset disabled={!editable || task.busy}>
              <legend>가이드라인 직접 평가 (네 항목 모두 선택)</legend>
              {(apiMode()
                ? mvpGuidelineItems
                : mockGuidelineItems.slice(0, 4)
              ).map((g, i) => (
                <Field key={g.title} label={g.title}>
                  <select
                    value={
                      evaluation[i] === undefined ? "" : String(evaluation[i])
                    }
                    onChange={(e) => {
                      const v = [...evaluation];
                      v[i] =
                        e.target.value === ""
                          ? undefined
                          : e.target.value === "true";
                      setEvaluation(v);
                    }}
                  >
                    <option value="">확인 필요</option>
                    <option value="true">충족</option>
                    <option value="false">미충족</option>
                  </select>
                </Field>
              ))}
            </fieldset>
          ) : (
            <>
              {(apiMode() ? [] : mockGuidelineItems.slice(0, 4)).map((g) => (
                <p className="row between" key={g.title}>
                  <span>{g.title}</span>
                  <Badge
                    tone={r.issues.includes(g.title) ? "warning" : "success"}
                  >
                    {r.issues.includes(g.title) ? "미충족" : "충족"}
                  </Badge>
                </p>
              ))}
              {r.evidence.map((e) => (
                <blockquote key={e}>{e}</blockquote>
              ))}
              <details hidden={apiMode()}>
                <summary>RAG 참고 근거 (가상)</summary>
                <p>{r.rag}</p>
              </details>
            </>
          )}
          <fieldset disabled={!editable || task.busy}>
            <Field label="직원 메모 · 내부용">
              <textarea
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
              />
            </Field>
            <fieldset className="field">
              <legend>최종 처리 선택</legend>
              <div className="choice-grid">
                {(
                  [
                    ["pass", "통과 · 발송 대기"],
                    ["revision", "수정 요청 · 같은 우체부"],
                    ["reject", "반려 · 다른 우체부"],
                  ] as const
                ).map(([id, label]) => (
                  <label
                    key={id}
                    className={`choice ${decision === id ? "chosen" : ""}`}
                  >
                    <input
                      type="radio"
                      name="reply-decision"
                      checked={decision === id}
                      onChange={() => setDecision(id)}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            <Button
              variant="primary"
              disabled={!decision || !evaluated}
              onClick={() => setModal(true)}
            >
              처리 확정
            </Button>
          </fieldset>
          {r.status !== "review" && (
            <p className="notice">처리가 완료된 답장은 읽기 전용입니다.</p>
          )}
          <details>
            <summary>수정 요청·반려·검수 이력 {r.history.length}건</summary>
            {r.approvedVersion !== undefined && (
              <p>직원 통과 버전: v{r.approvedVersion} · 실제 발송 없음</p>
            )}
            {r.history.map((h, i) => (
              <p key={i}>
                {dateLabel(h.at)} · {h.action}
                <small>{h.note}</small>
              </p>
            ))}
            {r.message && <blockquote>{r.message}</blockquote>}
            {r.evaluation.length > 0 && (
              <p>
                직접 평가:{" "}
                {r.evaluation
                  .map(
                    (v, i) =>
                      `${(apiMode() ? mvpGuidelineItems : mockGuidelineItems)[i].title} ${v ? "충족" : "미충족"}`,
                  )
                  .join(" · ")}
              </p>
            )}
          </details>
          {r.previousVersions.length > 0 && (
            <details>
              <summary>
                수정 전 답장 버전 {r.previousVersions.length}개 · 읽기 전용
              </summary>
              {r.previousVersions.map((v) => (
                <details key={v.version}>
                  <summary>
                    v{v.version} · {dateLabel(v.submittedAt)} · 이전 가상 분석
                  </summary>
                  <p>
                    {v.message} · {v.memo}
                  </p>
                  <DocumentViewer
                    pages={v.pages}
                    text={v.text}
                    evidence={v.evidence}
                    title={`이전 답장 v${v.version}`}
                    unreadable={v.recommendation === "unreadable"}
                  />
                </details>
              ))}
            </details>
          )}
        </Card>
      </div>
      {modal && decision && (
        <Modal
          title={
            decision === "revision"
              ? "W-10 · 수정 요청"
              : decision === "reject"
                ? "W-10-1 · 반려"
                : "통과 확정"
          }
          onClose={() => {
            if (!task.busy) setModal(false);
          }}
        >
          {decision === "revision" ? (
            <>
              <p>
                간단한 수정 항목만 선택하세요. 어조·내용 문제는 반려로
                처리합니다.
              </p>
              {revisionOptions.map((i) => (
                <label className="check" key={i}>
                  <input
                    type="checkbox"
                    checked={issues.includes(i)}
                    onChange={(e) =>
                      setIssues(
                        e.target.checked
                          ? [...issues, i]
                          : issues.filter((x) => x !== i),
                      )
                    }
                  />
                  {i}
                </label>
              ))}
              <Field label="추가 메시지 (선택)">
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required={requiresRevisionMessage(issues)}
                  aria-describedby={
                    requiresRevisionMessage(issues)
                      ? "revision-message-help"
                      : undefined
                  }
                />
              </Field>
              {requiresRevisionMessage(issues) && (
                <p id="revision-message-help" className="muted">
                  ‘기타’를 선택한 경우 구체적인 수정 내용을 추가 메시지에 반드시
                  입력해 주세요. 공백만 입력할 수 없습니다.
                </p>
              )}
            </>
          ) : (
            <p>
              {decision === "reject"
                ? "이 답장을 사용하지 않고 원 고민 편지를 다른 우체부에게 다시 공개합니다. 기존 우체부는 이 편지를 다시 선택할 수 없습니다."
                : "답장 검수를 완료하고 발송 대기로 전환합니다. 실제 발송은 하지 않습니다."}
            </p>
          )}
          <TaskFeedback {...task} />
          <div className="row">
            <Button disabled={task.busy} onClick={() => setModal(false)}>
              취소
            </Button>
            <Button
              variant={decision === "reject" ? "danger" : "primary"}
              disabled={
                task.busy ||
                (decision === "revision" &&
                  !!revisionRequestError(issues, message))
              }
              onClick={() => {
                void review();
              }}
            >
              {decision === "revision"
                ? "수정 요청 보내기"
                : decision === "reject"
                  ? "반려하기"
                  : "통과 최종 확정"}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
