import type { Reply } from "../prototype/model";
import { shortCode } from "../../shared/code";
import { canQuickReply } from "../prototype/review-routing";
import {
  ReviewMetricCards,
  ReviewSelectionBar,
} from "../../shared/ui/ReviewListUI";
import { Button } from "../../shared/ui/Primitives";
import downIcon from "../../assets/icons/chevron-down.svg";
export const unreadableReply = (r: Reply) =>
  r.recommendation === "unreadable" ||
  ["failed", "unreadable"].includes(r.processing.ocrStatus);
export function ReplyReviewList({
  replies,
  selected,
  onSelect,
  onOpen,
  onBulk,
  sort,
  onSort,
}: {
  replies: Reply[];
  selected: string[];
  onSelect: (ids: string[]) => void;
  onOpen: (id: string) => void;
  onBulk: () => void;
  sort: string;
  onSort: (sort: string) => void;
}) {
  const selectable = replies.filter(canQuickReply);
  const unreadable = replies.filter(unreadableReply).length;
  const rewrite = replies.filter(
    (r) => !unreadableReply(r) && r.recommendation === "rewrite",
  ).length;
  return (
    <div className="reply-review-list">
      <header>
        <div>
          <h1>답장 검수</h1>
          <p>
            우체부가 제출한 답장 {replies.length}통 · 확인 필요{" "}
            {unreadable + rewrite}통
          </p>
        </div>
        <div className="reply-sort">
          <select
            aria-label="답장 정렬"
            value={sort}
            onChange={(e) => onSort(e.target.value)}
          >
            <option value="priority">확인 필요 먼저</option>
            <option value="recent">최근 제출 순</option>
            <option value="oldest">오래된 제출 순</option>
          </select>
          <img src={downIcon} alt="" />
        </div>
      </header>
      <ReviewMetricCards
        items={[
          {
            label: "판독 불가",
            count: unreadable,
            hint: "원본 직접 확인",
            attention: true,
          },
          {
            label: "재작성 검토",
            count: rewrite,
            hint: "AI 재작성 추천",
            attention: true,
          },
          {
            label: "통과 추천",
            count: replies.filter(
              (r) =>
                r.status === "review" &&
                r.recommendation === "pass" &&
                !unreadableReply(r),
            ).length,
            hint: "확인 후 통과",
          },
          {
            label: "AI 분석 중",
            count: replies.filter((r) =>
              ["pending", "processing"].includes(r.processing.aiStatus),
            ).length,
            hint: "새로 제출된 답장",
          },
        ]}
      />
      <ReviewSelectionBar count={selected.length}>
        <Button variant="primary" onClick={onBulk}>
          일괄 통과
        </Button>
      </ReviewSelectionBar>
      <div className="reply-table-wrap">
        <table aria-label="답장 검수 목록">
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label="통과 추천 전체 선택"
                  checked={
                    !!selectable.length && selected.length === selectable.length
                  }
                  disabled={!selectable.length}
                  onChange={(e) =>
                    onSelect(
                      e.target.checked ? selectable.map((r) => r.id) : [],
                    )
                  }
                />
              </th>
              {[
                "답장 (고민 편지 코드)",
                "우체부",
                "제출일",
                "AI 판단 · 신뢰도",
                "AI 추천",
                "미충족 항목",
                "처리",
              ].map((title) => (
                <th key={title}>{title}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {replies.map((r) => {
              const direct = unreadableReply(r),
                attention = direct || r.recommendation === "rewrite";
              return (
                <tr
                  key={r.id}
                  className={attention ? "attention" : ""}
                  onClick={() => onOpen(r.id)}
                >
                  <td onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`${r.id} 선택`}
                      disabled={!canQuickReply(r)}
                      checked={selected.includes(r.id)}
                      onChange={(e) =>
                        onSelect(
                          e.target.checked
                            ? [...selected, r.id]
                            : selected.filter((id) => id !== r.id),
                        )
                      }
                    />
                  </td>
                  <td>
                    <button
                      className="reply-code"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpen(r.id);
                      }}
                    >
                      #{shortCode(r.letterId)}
                    </button>
                  </td>
                  <td>{r.postmanId}</td>
                  <td>
                    {new Date(r.submittedAt).toLocaleDateString("ko-KR", {
                      month: "2-digit",
                      day: "2-digit",
                    })}
                  </td>
                  <td>
                    {!direct && r.confidence != null ? (
                      <div className="reply-confidence">
                        <progress value={r.confidence} max={100} />
                        <strong>{r.confidence}%</strong>
                      </div>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    <span
                      className={`reply-recommendation ${direct ? "unreadable" : r.recommendation}`}
                    >
                      {r.status === "shipping"
                        ? "통과 완료 · 발송 대기"
                        : direct
                          ? "판독 불가"
                          : r.recommendation === "rewrite"
                            ? "재작성 검토"
                            : r.recommendation === "pass"
                              ? "통과 추천"
                              : "AI 분석 중"}
                    </span>
                  </td>
                  <td>
                    {direct
                      ? "원본 직접 확인 필요"
                      : r.issues.join(" · ") || "—"}
                  </td>
                  <td>
                    <Button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpen(r.id);
                      }}
                    >
                      검수 상세
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!replies.length && <p className="empty">검수할 답장이 없습니다.</p>}
      </div>
      <p className="reply-sort-note">
        정렬 고정: 판독 불가 → 재작성 검토 → 통과 추천 · 신뢰도는 AI 추천에 대한
        확신도입니다.
      </p>
    </div>
  );
}
