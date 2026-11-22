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
import { CameraCaptureFlow } from "../../shared/camera/CameraCaptureFlow";

interface Draft {
  region: string;
  collectedAt: string;
  letters: LetterDraft[];
  pages: Page[];
  receipt?: BatchReceipt;
}

function CameraIcon() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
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
  const [cameraOpen, setCameraOpen] = useState(false);
  const [editor, setEditor] = useState(false);
  const [editing, setEditing] = useState<string>();
  const [confirm, setConfirm] = useState(false);
  const [simulateFailure, setSimulateFailure] = useState(false);
  const patch = (value: Partial<Draft>) => save({ ...draft, ...value });

  function saveLetter(pagesToSave: Page[] = draft.pages) {
    if (!pagesToSave.length) return;
    const next = createLetterDraft(pagesToSave, editing);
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
      <div className="mobile-frame volunteer-page">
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
    <div className="mobile-frame volunteer-page">
      <div className="volunteer-scroll-body">
        <header className="volunteer-header">
          <h1 className="volunteer-title">
            고민 편지를 촬영해
            <br />
            등록해 주세요
          </h1>
        </header>

        <section className="volunteer-meta-card" aria-label="수거 정보">
          <label className="volunteer-meta-row">
            <span className="volunteer-meta-label">
              수거 지역 <em aria-hidden="true">*</em>
            </span>
            <select
              aria-label="수거 지역"
              value={draft.region}
              onChange={(e) => patch({ region: e.target.value })}
            >
              {["서울", "대구", "부산", "광주", "대전", "인천", "기타"].map(
                (v) => (
                  <option key={v}>{v}</option>
                ),
              )}
            </select>
          </label>
          <label className="volunteer-meta-row">
            <span className="volunteer-meta-label">수거 일시</span>
            <input
              aria-label="수거 일시 (한국 시간)"
              type="datetime-local"
              value={draft.collectedAt}
              onChange={(e) => patch({ collectedAt: e.target.value })}
            />
          </label>
        </section>

        <button
          type="button"
          className="volunteer-capture-cta"
          disabled={task.busy}
          onClick={() => {
            setEditing(undefined);
            patch({ pages: [] });
            setCameraOpen(true);
          }}
        >
          <span className="volunteer-capture-icon">
            <CameraIcon />
          </span>
          <span className="volunteer-capture-label">고민 편지 촬영하기</span>
        </button>

        <div className="volunteer-privacy-row">
          <p className="volunteer-privacy-note">
            <LockIcon />
            <span>사본은 기기(앨범)에 저장되지 않아요</span>
          </p>
          <button
            type="button"
            className="volunteer-file-link"
            disabled={task.busy}
            onClick={() => {
              setEditing(undefined);
              setEditor(true);
            }}
          >
            파일로 등록하기
          </button>
        </div>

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
        </Card>

        <TaskFeedback {...task} />
        {error && (
          <p role="alert" className="notice error">
            {error}
          </p>
        )}
      </div>

      <div className="volunteer-bottom-action">
        <Button
          variant="primary"
          disabled={!draft.letters.length || !draft.collectedAt || task.busy}
          onClick={() => setConfirm(true)}
        >
          {draft.letters.length > 0
            ? `${draft.letters.length}통 한 번에 보내기`
            : "편지를 촬영해 주세요"}
        </Button>
      </div>

      <CameraCaptureFlow
        open={cameraOpen}
        title="고민 편지 촬영"
        itemLabel="편지"
        itemIndex={draft.letters.length + 1}
        totalSavedCount={draft.letters.length}
        continuousBatch={true}
        guideTooltip="편지 전체가 잘리지 않게 맞춰 주세요"
        maxCaptureDimension={apiMode() ? 1600 : 1200}
        onSave={(photos) => saveLetter(photos)}
        onGoToSubmit={() => {
          setCameraOpen(false);
          setConfirm(true);
        }}
        onClose={() => setCameraOpen(false)}
        onFallbackToFile={() => {
          setCameraOpen(false);
          setEditor(true);
        }}
      />

      {editor && (
        <Modal
          title={editing ? "편지 사진 수정" : "편지 사진 · 텍스트 등록"}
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
              onClick={() => saveLetter(draft.pages)}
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
