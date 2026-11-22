import { apiMode } from "../prototype/api-mode";
import { useEffect, useRef, useState } from "react";
import type { BatchReceipt, LetterDraft, Page } from "../prototype/model";
import { createLetterDraft } from "../prototype/model";
import { samplePage } from "../prototype/fixtures";
import { usePrototype, useTask } from "../prototype/PrototypeContext";
import { useStoredState } from "../../shared/useStoredState";
import { Button, Modal, TaskFeedback } from "../../shared/ui/Primitives";
import { PrototypePageEditor } from "../prototype/PrototypePageEditor";
import { CameraCaptureFlow } from "../../shared/camera/CameraCaptureFlow";
import {
  clearEncryptedDraft,
  loadEncryptedDraft,
  saveEncryptedDraft,
} from "./draftStorage";
import { currentKstDateTimeLocal } from "./format";
import { VolunteerReviewList } from "./VolunteerReviewList";
import { VolunteerSendingView } from "./VolunteerSendingView";
import { VolunteerCompleteView } from "./VolunteerCompleteView";

interface Draft {
  region: string;
  collectedAt: string;
  letters: LetterDraft[];
  pages: Page[];
  receipt?: BatchReceipt;
}

type VolunteerScreen = "home" | "review" | "sending" | "complete";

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
      collectedAt: currentKstDateTimeLocal(apiMode() ? undefined : state.now),
      letters: [],
      pages: [],
    },
    !apiMode(),
  );

  const [screen, setScreen] = useState<VolunteerScreen>(() =>
    draft.receipt ? "complete" : "home",
  );
  const [cameraOpen, setCameraOpen] = useState(false);
  const [editor, setEditor] = useState(false);
  const [editing, setEditing] = useState<string>();
  const [sendFailed, setSendFailed] = useState(false);
  const [simulateFailure, setSimulateFailure] = useState(false);
  const hydratedRef = useRef(false);

  const patch = (value: Partial<Draft>) => save({ ...draft, ...value });

  // Restore encrypted unsent draft from IndexedDB on mount if present
  useEffect(() => {
    let active = true;
    void loadEncryptedDraft().then((restored) => {
      hydratedRef.current = true;
      if (!active || !restored || draft.receipt || draft.letters.length > 0) {
        return;
      }
      save({
        ...draft,
        region: restored.region || draft.region,
        collectedAt: restored.collectedAt || draft.collectedAt,
        letters: restored.letters,
      });
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist unsent letters in encrypted IndexedDB whenever letters change
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (draft.letters.length > 0) {
      void saveEncryptedDraft({
        region: draft.region,
        collectedAt: draft.collectedAt,
        letters: draft.letters,
      });
    } else {
      void clearEncryptedDraft();
    }
  }, [draft.collectedAt, draft.letters, draft.region]);

  function saveLetter(
    pagesToSave: Page[] = draft.pages,
    options: { goToReview?: boolean } = {},
  ) {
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
    if (options.goToReview) {
      setScreen("review");
    }
  }

  async function send() {
    if (!draft.letters.length || !draft.collectedAt) return;
    setSendFailed(false);
    setScreen("sending");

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
      await clearEncryptedDraft();
      save({ ...draft, letters: [], pages: [], receipt });
      setSimulateFailure(false);
      setScreen("complete");
    } else {
      setSimulateFailure(false);
      setScreen("review");
      setSendFailed(true);
    }
  }

  function resetToHome() {
    save({
      ...draft,
      collectedAt: currentKstDateTimeLocal(apiMode() ? undefined : state.now),
      letters: [],
      pages: [],
      receipt: undefined,
    });
    setScreen("home");
  }

  // V-06: Sending screen
  if (screen === "sending") {
    return <VolunteerSendingView letterCount={draft.letters.length} />;
  }

  // V-07: Complete screen (keep region, reset collectedAt on "처음으로", hide letter codes)
  if (screen === "complete" || draft.receipt) {
    const complete = draft.receipt;
    const latest = complete?.folder;
    return (
      <VolunteerCompleteView
        region={latest?.region ?? draft.region}
        collectedAt={latest?.collectedAt ?? draft.collectedAt}
        letterCount={complete?.letterIds.length ?? 0}
        onResetToHome={resetToHome}
      />
    );
  }

  // V-04: Review list screen
  if (screen === "review") {
    return (
      <>
        <VolunteerReviewList
          region={draft.region}
          collectedAt={draft.collectedAt}
          letters={draft.letters}
          busy={task.busy}
          simulateFailure={simulateFailure}
          onSimulateFailureChange={setSimulateFailure}
          onBack={() => setScreen("home")}
          onAddMore={() => {
            setEditing(undefined);
            patch({ pages: [] });
            setCameraOpen(true);
          }}
          onAddByFile={() => {
            setEditing(undefined);
            patch({ pages: [] });
            setEditor(true);
          }}
          onInspectLetter={(letter) => {
            patch({ pages: letter.pages });
            setEditing(letter.id);
            setEditor(true);
          }}
          onDeleteLetter={(letterId) => {
            const remaining = draft.letters.filter((x) => x.id !== letterId);
            patch({ letters: remaining });
            if (remaining.length === 0) {
              setScreen("home");
            }
          }}
          onSubmitBatch={() => {
            void send();
          }}
        />

        {sendFailed && (
          <Modal title="전송하지 못했어요" onClose={() => setSendFailed(false)}>
            <p className="muted">
              네트워크 상태를 확인한 뒤 다시 보내 주세요. 촬영한{" "}
              {draft.letters.length}통은 목록에 그대로 보관되어 있어요.
            </p>
            <TaskFeedback {...task} />
            <div className="row">
              <Button onClick={() => setSendFailed(false)}>닫기</Button>
              <Button
                variant="primary"
                onClick={() => {
                  void send();
                }}
              >
                다시 보내기
              </Button>
            </div>
          </Modal>
        )}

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
            setScreen("review");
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
                onClick={() => saveLetter(draft.pages, { goToReview: true })}
              >
                {draft.pages.length}장 묶어서 편지 한 통 저장
              </Button>
            </div>
          </Modal>
        )}
      </>
    );
  }

  // V-01: Volunteer Home (clean entry up to privacy note)
  return (
    <div className="mobile-frame volunteer-page volunteer-v01">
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

        {draft.letters.length > 0 && (
          <button
            type="button"
            className="v01-unsent-banner"
            onClick={() => setScreen("review")}
          >
            <span>보내지 않은 편지 {draft.letters.length}통이 있어요</span>
            <strong>확인·보내기 →</strong>
          </button>
        )}

        {!apiMode() && (
          <details className="upload-demo-tools">
            <summary>시연 도구</summary>
            <Button
              onClick={() => {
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
                });
                setScreen("review");
              }}
            >
              가상 편지 5통 준비 (첫 편지는 2장)
            </Button>
          </details>
        )}

        {error && (
          <p role="alert" className="notice error">
            {error}
          </p>
        )}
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
          setScreen("review");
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
              onClick={() => saveLetter(draft.pages, { goToReview: true })}
            >
              {draft.pages.length}장 묶어서 편지 한 통 저장
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
