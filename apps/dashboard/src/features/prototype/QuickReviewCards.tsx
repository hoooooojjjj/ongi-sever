import { useEffect, useState } from "react";
import { shortCode } from "../../shared/code";
import type { Letter, Reply, ReviewConfirmation } from "./model";
import { usePrototype, useTask } from "./PrototypeContext";
import {
  canQuickLetter,
  canQuickReply,
  reviewConfirmed,
  reviewStamp,
} from "./review-routing";
import {
  Badge,
  Button,
  Card,
  Empty,
  Modal,
  TaskFeedback,
  dateLabel,
} from "../../shared/ui/Primitives";
import { DocumentViewer } from "../../shared/ui/DocumentViewer";
type Item = Letter | Reply;
const isLetter = (item: Item): item is Letter => "analysis" in item;
const eligible = (item: Item) =>
  isLetter(item) ? canQuickLetter(item) : canQuickReply(item);
function Evidence({ item }: { item: Item }) {
  const rawEvidence = isLetter(item) ? item.analysis.evidence : item.evidence;
  const evidence = Array.isArray(rawEvidence) ? rawEvidence : [];
  return (
    <>
      <p>
        <strong>주요 판단 근거</strong>
      </p>
      {evidence.length ? (
        evidence.map((text, i) => <blockquote key={i}>{text}</blockquote>)
      ) : (
        <p className="muted">
          문장별 근거는 제공되지 않았습니다. 사본과 아래 참고 내용을 직접 확인해
          주세요.
        </p>
      )}
      {!isLetter(item) && (
        <>
          <p>
            보고된 미충족 항목 {item.issues.length}개 · 항목별 AI 평가는 미제공
          </p>
          <p className="muted">{item.rag || "판단 참고 내용 미제공"}</p>
        </>
      )}
    </>
  );
}
export function QuickReviewCards({
  target,
  items,
  onDetail,
  onDetailed,
}: {
  target: "letter" | "reply";
  items: Item[];
  onDetail: (id: string) => void;
  onDetailed: () => void;
}) {
  const { state, data } = usePrototype();
  const task = useTask();
  const [reviewed, setReviewed] = useState<Record<string, ReviewConfirmation>>(
    {},
  );
  const [selected, setSelected] = useState<string[]>([]);
  const [previewId, setPreviewId] = useState("");
  const [previewChecked, setPreviewChecked] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    ids: string[];
    proofs: Record<string, ReviewConfirmation>;
    versions: Record<string, number>;
  }>();
  const current = (id: string) =>
    target === "letter"
      ? state.letters.find((l) => l.id === id)
      : state.replies.find((r) => r.id === id);
  const preview = current(previewId);
  const previewStamp = preview ? reviewStamp(preview) : "";
  useEffect(() => setPreviewChecked(false), [previewStamp]);
  const checkedItems = items.filter(
    (item) => eligible(item) && reviewConfirmed(item, reviewed[item.id]),
  );
  const ids = selected.filter((id) =>
    checkedItems.some((item) => item.id === id),
  );
  const confirmationValid =
    !!confirmation?.ids.length &&
    confirmation.ids.every((id) => {
      const item = current(id);
      return (
        !!item &&
        eligible(item) &&
        reviewConfirmed(item, confirmation.proofs[id])
      );
    });
  function confirm(ids: string[]) {
    setConfirmation({
      ids: [...ids],
      proofs: Object.fromEntries(ids.map((id) => [id, reviewed[id]])),
      versions: Object.fromEntries(
        ids.map((id) => {
          const item = current(id);
          return [id, item && !isLetter(item) ? item.version : 1];
        }),
      ),
    });
  }
  async function submit() {
    if (!confirmation || !confirmationValid) return;
    const operation =
      target === "letter"
        ? () =>
            data.classify({
              ids: confirmation.ids,
              decision: "normal" as const,
              quickReview: confirmation.proofs,
            })
        : () =>
            data.reviewReply({
              ids: confirmation.ids,
              decision: "pass" as const,
              memo: "직원 빠른 확인 · 사본/판단 근거 직접 확인",
              issues: [],
              message: "",
              evaluation: [],
              versions: confirmation.versions,
              quickReview: confirmation.proofs,
            });
    if (await task.run(operation)) {
      setConfirmation(undefined);
      setSelected([]);
    }
  }
  return (
    <div className="quick-review-list">
      <TaskFeedback {...task} />
      <p className="notice">
        합성 OCR·AI 추천을 사용하는 시연입니다. 운영 가이드는 미등록이며 검증된
        신뢰도 수치는 제공하지 않습니다.
      </p>
      {!!items.length && (
        <div className="selection-bar">
          <label className="check">
            <input
              type="checkbox"
              aria-label="직접 확인한 항목 전체 선택"
              checked={
                !!checkedItems.length && ids.length === checkedItems.length
              }
              disabled={!checkedItems.length}
              onChange={(e) =>
                setSelected(
                  e.target.checked ? checkedItems.map((item) => item.id) : [],
                )
              }
            />
            직접 확인한 항목 선택
          </label>
          <strong>{ids.length}통 선택됨</strong>
          <Button
            variant="primary"
            disabled={!ids.length || task.busy}
            onClick={() => confirm(ids)}
          >
            {target === "letter"
              ? "선택한 편지 일괄 일반 확정"
              : "선택한 답장 일괄 통과"}
          </Button>
        </div>
      )}
      {items.map((item) => {
        const checked = reviewConfirmed(item, reviewed[item.id]);
        return (
          <Card key={item.id} className="quick-review-card">
            <div className="row between">
              <label className="check">
                <input
                  type="checkbox"
                  aria-label={item.id + " 빠른 확인 선택"}
                  disabled={!checked || task.busy}
                  checked={ids.includes(item.id)}
                  onChange={(e) =>
                    setSelected(
                      e.target.checked
                        ? [...selected, item.id]
                        : selected.filter((id) => id !== item.id),
                    )
                  }
                />
                <strong>
                  {shortCode(isLetter(item) ? item.id : item.letterId)}
                </strong>
              </label>
              <Badge tone="success">
                AI {isLetter(item) ? "일반 편지 추천" : "통과 추천"}
              </Badge>
            </div>
            <p className="muted">
              {isLetter(item)
                ? item.category + " · " + shortCode(item.folderId)
                : item.postmanId +
                  " · " +
                  dateLabel(item.submittedAt) +
                  " · " +
                  shortCode(item.id) +
                  " v" +
                  item.version}
            </p>
            <p>OCR 완료 · AI 분석 완료 · 검증된 신뢰도 미제공</p>
            <p>
              <strong>내용 미리보기</strong> · OCR 앞부분
            </p>
            <p className="paper-excerpt">
              {item.text.slice(0, 180)}
              {item.text.length > 180 ? "…" : ""}
            </p>
            <Evidence item={item} />
            <p>
              <Badge>
                {target === "letter"
                  ? "직원 최종 분류 대기"
                  : "직원 최종 검수 대기"}
              </Badge>
              {checked && (
                <Badge tone="success">사본·근거 직접 확인 완료</Badge>
              )}
            </p>
            <div className="row">
              <Button
                onClick={() => {
                  setPreviewId(item.id);
                  setPreviewChecked(false);
                }}
              >
                사본·근거 확인
              </Button>
              <Button
                variant="primary"
                disabled={!checked || task.busy}
                onClick={() => confirm([item.id])}
              >
                {target === "letter" ? "일반 확정" : "통과 확정"}
              </Button>
              <Button onClick={() => onDetail(item.id)}>상세 검토</Button>
              <Button
                disabled={task.busy}
                onClick={async () => {
                  if (
                    await task.run(() =>
                      data.requestDetailedReview({ target, id: item.id }),
                    )
                  )
                    onDetailed();
                }}
              >
                정밀 검토로 이동
              </Button>
            </div>
          </Card>
        );
      })}
      {!items.length && (
        <Empty>현재 조건에 맞는 빠른 확인 대상이 없습니다.</Empty>
      )}
      {previewId && (
        <Modal
          title="사본과 판단 근거 직접 확인"
          onClose={() => setPreviewId("")}
        >
          {preview ? (
            <>
              <DocumentViewer
                pages={preview.pages}
                text={preview.text}
                evidence={
                  isLetter(preview)
                    ? preview.analysis.evidence
                    : preview.evidence
                }
              />
              <Evidence item={preview} />
              {!isLetter(preview) && (
                <details>
                  <summary>원 고민 편지 비교</summary>
                  {state.letters.find((l) => l.id === preview.letterId) && (
                    <DocumentViewer
                      pages={
                        state.letters.find((l) => l.id === preview.letterId)!
                          .pages
                      }
                      text={
                        state.letters.find((l) => l.id === preview.letterId)!
                          .text
                      }
                    />
                  )}
                </details>
              )}
              {!eligible(preview) && (
                <p role="alert" className="notice">
                  현재 결과가 변경되어 빠른 확인 대상에서 제외되었습니다. 정밀
                  검토에서 확인해 주세요.
                </p>
              )}
              <label className="check">
                <input
                  aria-label="사본과 판단 근거 직접 확인"
                  type="checkbox"
                  checked={previewChecked}
                  onChange={(e) => setPreviewChecked(e.target.checked)}
                  disabled={!eligible(preview)}
                />
                사본과 판단 근거를 직접 확인했습니다.
              </label>
              <Button
                variant="primary"
                disabled={!previewChecked || !eligible(preview)}
                onClick={() => {
                  setReviewed({
                    ...reviewed,
                    [preview.id]: {
                      stamp: reviewStamp(preview),
                      confirmed: true,
                    },
                  });
                  setPreviewId("");
                }}
              >
                확인 완료
              </Button>
            </>
          ) : (
            <Empty>항목을 찾을 수 없습니다.</Empty>
          )}
        </Modal>
      )}
      {confirmation && (
        <Modal
          title={target === "letter" ? "일반 편지 확정 확인" : "답장 통과 확인"}
          onClose={() => {
            if (!task.busy) setConfirmation(undefined);
          }}
        >
          <p>
            직원이 직접 확인한 {confirmation.ids.length}통을{" "}
            {target === "letter"
              ? "일반 편지로 확정해 우체부 선택 목록에 공개"
              : "검수 통과 후 발송 대기로 변경"}
            합니다. 실제 발송은 하지 않습니다.
          </p>
          <p>{confirmation.ids.join(" · ")}</p>
          {!confirmationValid && (
            <p role="alert">
              상태 또는 분석 결과가 바뀌었습니다. 최신 사본과 근거를 다시 확인해
              주세요.
            </p>
          )}
          <TaskFeedback {...task} />
          <Button
            variant="primary"
            disabled={task.busy || !confirmationValid}
            onClick={() => {
              void submit();
            }}
          >
            직원 최종 확정
          </Button>
        </Modal>
      )}
    </div>
  );
}
