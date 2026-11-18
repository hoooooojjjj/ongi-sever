import { apiMode } from "../prototype/api-mode";
import { shortCode } from "../../shared/code";
import { useState } from "react";
import type { BatchReceipt, LetterDraft, Page } from "../prototype/model";
import { createLetterDraft } from "../prototype/model";
import { samplePage } from "../prototype/fixtures";
import { usePrototype, useTask } from "../prototype/PrototypeContext";
import { useStoredState } from "../../shared/useStoredState";
import {
  Badge,
  Button,
  Card,
  Empty,
  Field,
  Modal,
  TaskFeedback,
  dateLabel,
} from "../../shared/ui/Primitives";
import { PrototypePageEditor } from "../prototype/PrototypePageEditor";
interface Draft {
  region: string;
  collectedAt: string;
  letters: LetterDraft[];
  pages: Page[];
  receipt?: BatchReceipt;
}
export function VolunteerPage({ name }: { name: string }) {
  const { state, data } = usePrototype();
  const task = useTask();
  const [draft, save, error] = useStoredState<Draft>(
    "ongi.prototype.volunteer-draft",
    {
      region: "대구",
      collectedAt: new Date(Date.parse(state.now) + 9 * 3600000)
        .toISOString()
        .slice(0, 16),
      letters: [],
      pages: [],
    },
    !apiMode(),
  );
  const [editor, setEditor] = useState(false);
  const [editing, setEditing] = useState<string>();
  const [confirm, setConfirm] = useState(false);
  const [simulateFailure, setSimulateFailure] = useState(false);
  const patch = (value: Partial<Draft>) => save({ ...draft, ...value });
  function saveLetter() {
    if (!draft.pages.length) return;
    const next = createLetterDraft(draft.pages, editing);
    save({
      ...draft,
      letters: editing
        ? draft.letters.map((l) => (l.id === editing ? next : l))
        : [...draft.letters, next],
      pages: [],
    });
    setEditor(false);
    setEditing(undefined);
  }
  async function send() {
    let receipt: BatchReceipt | undefined;
    const ok = await task.run(
      async () => {
        receipt = await data.uploadBatch({
          region: draft.region,
          collectedAt: new Date(draft.collectedAt + "+09:00").toISOString(),
          volunteer: name,
          letters: draft.letters,
        });
      },
      "묶음 전송을 완료했습니다.",
      simulateFailure,
    );
    if (ok && receipt) {
      save({ ...draft, letters: [], pages: [], receipt });
      setConfirm(false);
    } else setSimulateFailure(false);
  }
  const complete = draft.receipt;
  const latest = complete?.folder;
  if (complete)
    return (
      <div className="mobile-frame">
        <Card>
          <div className="celebration">✓</div>
          <h1>편지 전송 완료!</h1>
          <p>
            온기에 잘 도착했어요. 접수 묶음을 저장했습니다. 이제 화면을 닫아도
            됩니다.
          </p>
          {latest && (
            <>
              <Badge>{shortCode(latest.id)}</Badge>
              <p>
                {latest.region} · {dateLabel(latest.collectedAt)}
              </p>
              <p>{complete.letterIds.map(shortCode).join(", ")}</p>
            </>
          )}
          <Button
            variant="primary"
            onClick={() => patch({ receipt: undefined })}
          >
            처음으로
          </Button>
        </Card>
      </div>
    );
  return (
    <div className="mobile-frame">
      <header>
        <Badge>편지 접수</Badge>
        <h1>수거한 편지 등록</h1>
        <p className="muted">{name}님, 한 통씩 묶어 한 번에 보내요.</p>
      </header>
      <Card>
        <Field label="수거 지역">
          <select
            value={draft.region}
            onChange={(e) => patch({ region: e.target.value })}
          >
            {["서울", "대구", "부산", "광주", "대전", "인천", "기타"].map(
              (v) => (
                <option key={v}>{v}</option>
              ),
            )}
          </select>
        </Field>
        <Field label="수거 일시 (한국 시간)">
          <input
            type="datetime-local"
            value={draft.collectedAt}
            onChange={(e) => patch({ collectedAt: e.target.value })}
          />
        </Field>
        <Button
          variant="primary"
          disabled={task.busy}
          onClick={() => {
            setEditor(true);
            setEditing(undefined);
          }}
        >
          ＋ 고민 편지 등록
        </Button>
        {!apiMode() && (
          <details className="upload-demo-tools">
            <summary>시연 도구</summary>
            <Button
              onClick={() =>
                patch({
                  letters: [
                    ...draft.letters,
                    ...Array.from({ length: 5 }, (_, i) =>
                      createLetterDraft(
                        i === 0
                          ? [samplePage(i), samplePage(i + 1)]
                          : [samplePage(i)],
                      ),
                    ),
                  ],
                })
              }
            >
              가상 편지 5통 준비 (첫 편지는 2장)
            </Button>
          </details>
        )}
      </Card>
      <Card>
        <h2>촬영한 고민 편지 {draft.letters.length}통</h2>
        <p className="muted">{draft.region} · 한 카드가 편지 한 통입니다.</p>
        {!draft.letters.length && <Empty>아직 등록한 편지가 없어요.</Empty>}
        <div className="batch-grid">
          {draft.letters.map((l, i) => (
            <div className="batch-item" key={l.id}>
              {l.pages[0].src.startsWith("data:text/plain") ? (
                <span>임시 텍스트 편지</span>
              ) : (
                <img src={l.pages[0].src} alt={`${i + 1}번째 편지`} />
              )}
              <strong>
                {i + 1}번째 · {l.pages.length}장
              </strong>
              <div className="row">
                <Button
                  onClick={() => {
                    patch({ pages: l.pages });
                    setEditing(l.id);
                    setEditor(true);
                  }}
                >
                  확인·수정
                </Button>
                <Button
                  aria-label={`${i + 1}번째 편지 삭제`}
                  onClick={() =>
                    patch({
                      letters: draft.letters.filter((x) => x.id !== l.id),
                    })
                  }
                >
                  삭제
                </Button>
              </div>
            </div>
          ))}
        </div>
        {!apiMode() && (
          <details className="upload-demo-tools">
            <summary>시연 도구</summary>
            <Field label="실패·재시도 시연">
              <span className="check">
                <input
                  type="checkbox"
                  checked={simulateFailure}
                  onChange={(e) => setSimulateFailure(e.target.checked)}
                />
                다음 전송 1회 실패시키기
              </span>
            </Field>
          </details>
        )}
        <Button
          variant="primary"
          disabled={!draft.letters.length || !draft.collectedAt || task.busy}
          onClick={() => setConfirm(true)}
        >
          {draft.letters.length}통 한 번에 보내기
        </Button>
      </Card>
      <TaskFeedback {...task} />
      {error && (
        <p role="alert" className="notice error">
          {error}
        </p>
      )}
      {editor && (
        <Modal
          title={editing ? "편지 사진 수정" : "편지 사진 등록"}
          onClose={() => {
            setEditor(false);
            setEditing(undefined);
          }}
        >
          <PrototypePageEditor
            pages={draft.pages}
            onChange={(pages) => patch({ pages })}
          />
          <div className="row">
            <Button
              onClick={() => {
                setEditor(false);
                setEditing(undefined);
                patch({ pages: [] });
              }}
            >
              등록 취소
            </Button>
            <Button
              variant="primary"
              disabled={!draft.pages.length}
              onClick={saveLetter}
            >
              {draft.pages.length}장 묶어서 편지 한 통 저장
            </Button>
          </div>
        </Modal>
      )}
      {confirm && (
        <Modal
          title="묶음을 전송할까요?"
          onClose={() => {
            if (!task.busy) setConfirm(false);
          }}
        >
          <p>
            {draft.region}에서 수거한 편지 {draft.letters.length}통을 직원 접수
            폴더로 보냅니다. 실제 외부 전송은 없습니다.
          </p>
          <TaskFeedback {...task} />
          <div className="row">
            <Button disabled={task.busy} onClick={() => setConfirm(false)}>
              취소
            </Button>
            <Button
              variant="primary"
              disabled={task.busy}
              onClick={() => {
                void send();
              }}
            >
              {task.error ? "다시 시도" : "묶음 전송 확인"}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
