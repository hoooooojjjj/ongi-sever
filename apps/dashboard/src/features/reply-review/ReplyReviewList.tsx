import { useState } from "react";
import type { Folder, Letter, Reply } from "../prototype/model";
import { postmanLabel } from "../prototype/postman-identity";
import { replyIndex } from "./replyIndex";
import { sortReplyReview, unreadableReply } from "./replyReviewOrder";
import downIcon from "../../assets/icons/figma-down.svg";
import rightIcon from "../../assets/icons/figma-right.svg";
import alertIcon from "../../assets/icons/figma-alert.svg";
import penIcon from "../../assets/icons/figma-pen.svg";
import checkIcon from "../../assets/icons/figma-check.svg";
import clipIcon from "../../assets/icons/figma-clip.svg";
import tabCheckIcon from "../../assets/icons/figma-tab-check.svg";

export type ReplyReviewTab = "needs" | "complete";

export function ReplyReviewList({
  replies,
  letters,
  folders,
  totalSubmitted,
  onOpen,
  sort,
  onSort,
  initialTab = "needs",
}: {
  replies: Reply[];
  letters: Letter[];
  folders: Folder[];
  totalSubmitted: number;
  onOpen: (id: string) => void;
  sort: string;
  onSort: (sort: string) => void;
  initialTab?: ReplyReviewTab;
}) {
  const [tab, setTab] = useState<ReplyReviewTab>(initialTab);
  const needs = sortReplyReview(
    replies.filter((r) => r.status === "review"),
    sort,
  );
  const complete = [...replies.filter((r) => r.status !== "review")].sort(
    (a, b) =>
      b.submittedAt.localeCompare(a.submittedAt) || a.id.localeCompare(b.id),
  );
  const visible = tab === "needs" ? needs : complete;
  const unreadable = needs.filter(unreadableReply).length;
  const rewrite = needs.filter(
    (r) => !unreadableReply(r) && r.recommendation === "rewrite",
  ).length;
  const pass = needs.filter(
    (r) => !unreadableReply(r) && r.recommendation === "pass",
  ).length;

  return (
    <div className="reply-review-list">
      <header>
        <div>
          <h1>답장 검수</h1>
          <p>
            우체부가 제출한 답장 {totalSubmitted}통 · 확정 필요 {needs.length}통
          </p>
        </div>
        <div className="reply-sort">
          <select
            aria-label="답장 정렬"
            value={sort}
            onChange={(e) => onSort(e.target.value)}
          >
            <option value="priority">우선 검토 먼저</option>
            <option value="recent">최근 제출 순</option>
            <option value="oldest">오래된 제출 순</option>
          </select>
          <img src={downIcon} alt="" />
        </div>
      </header>

      <div className="review-list-metrics" aria-label="답장 검수 현황 요약">
        <section className={rewrite ? "attention" : ""}>
          <span>
            <img src={penIcon} alt="" /> 재작성 검토
          </span>
          <strong>{rewrite}통</strong>
        </section>
        <section className={unreadable ? "attention" : ""}>
          <span>
            <img src={alertIcon} alt="" /> 판독 불가
          </span>
          <strong>{unreadable}통</strong>
        </section>
        <section className={pass ? "pass-recommended" : ""}>
          <span>
            <img src={checkIcon} alt="" /> 통과 추천
          </span>
          <strong>{pass}통</strong>
        </section>
      </div>

      <div
        className="design-list-tabs"
        role="tablist"
        aria-label="답장 검수 상태"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "needs"}
          className={tab === "needs" ? "active" : ""}
          onClick={() => setTab("needs")}
        >
          <img src={clipIcon} alt="" /> 확정 필요 {needs.length}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "complete"}
          className={tab === "complete" ? "active" : ""}
          onClick={() => setTab("complete")}
        >
          <img src={tabCheckIcon} alt="" /> 처리 완료 {complete.length}
        </button>
      </div>

      <div className="reply-table-wrap">
        <table aria-label="답장 검수 목록">
          <thead>
            <tr>
              <th>답장 인덱스</th>
              <th>우체부</th>
              <th>제출일</th>
              <th>AI 추천</th>
              <th aria-label="상세 이동" />
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const letter = letters.find((item) => item.id === r.letterId);
              const folder = folders.find(
                (item) => item.id === letter?.folderId,
              );
              const index = replyIndex(r, letter, folder);
              const direct = unreadableReply(r);
              const attention =
                tab === "needs" && (direct || r.recommendation === "rewrite");
              const analyzing = ["pending", "processing"].includes(
                r.processing.aiStatus,
              );
              const recommendation =
                tab === "complete"
                  ? r.status === "shipping"
                    ? "통과 완료 · 발송 대기"
                    : r.status === "revision"
                      ? "수정 요청 · 재제출 대기"
                      : "반려 완료"
                  : analyzing
                    ? "AI 분석 중"
                    : direct
                      ? "판독 불가"
                      : r.recommendation === "rewrite"
                        ? "재작성 검토"
                        : r.recommendation === "pass"
                          ? "통과 추천"
                          : "직원 확인 필요";
              return (
                <tr
                  key={r.id}
                  className={`${attention ? "attention" : ""} ${analyzing ? "analyzing" : ""}`}
                  aria-disabled={tab === "needs" && analyzing}
                  onClick={
                    tab === "needs" && analyzing
                      ? undefined
                      : () => onOpen(r.id)
                  }
                >
                  <td>
                    <button
                      className="reply-code"
                      disabled={tab === "needs" && analyzing}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpen(r.id);
                      }}
                    >
                      {index.title}
                    </button>
                    <small>{index.code}</small>
                  </td>
                  <td>{postmanLabel(r.postmanId)}</td>
                  <td>
                    {new Date(r.submittedAt).toLocaleDateString("ko-KR", {
                      month: "2-digit",
                      day: "2-digit",
                    })}
                  </td>
                  <td>
                    <span
                      className={`reply-recommendation ${tab === "complete" ? (r.status === "shipping" ? "pass" : r.status === "revision" ? "rewrite" : "rejected") : analyzing ? "analyzing" : direct ? "unreadable" : r.recommendation}`}
                    >
                      {recommendation}
                    </span>
                  </td>
                  <td className="reply-row-arrow" aria-hidden="true">
                    <img src={rightIcon} alt="" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!visible.length && (
          <p className="empty">
            {tab === "needs"
              ? "확인이 필요한 답장이 없습니다."
              : "처리 완료된 답장이 없습니다."}
          </p>
        )}
      </div>
    </div>
  );
}
