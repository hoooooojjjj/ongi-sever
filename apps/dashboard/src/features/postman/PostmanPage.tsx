import { useCaptureLimits } from "../../shared/camera/useCaptureLimits";
import { apiMode } from "../prototype/api-mode";
import { useEffect, useState } from "react";
import { usePrototype, useTask } from "../prototype/PrototypeContext";
import {
  availableLetters,
  canReadAssignedLetter,
  statusLabels,
  waitingDays,
} from "../prototype/model";
import type { Letter, Page } from "../prototype/model";
import { useEncryptedDraft } from "../../shared/storage/useEncryptedDraft";
import {
  Badge,
  Button,
  Empty,
  Modal,
  TaskFeedback,
} from "../../shared/ui/Primitives";
import { PrototypePageEditor } from "../prototype/PrototypePageEditor";
import { CameraCaptureFlow } from "../../shared/camera/CameraCaptureFlow";
import { postmanDraftStore } from "./draftStorage";
import { PostmanGuidelineView } from "./PostmanGuidelineView";
import { PostmanReplyReviewView } from "./PostmanReplyReviewView";
import {
  PostmanCompleteView,
  PostmanSendingView,
} from "./PostmanReplyCompleteView";
import {
  letterCategoryTags,
  summarizeAvailableCategories,
  summarizePostmanMine,
} from "./summary";
import { findAutoReleasedNotice, findPostmanReminder } from "./reminders";
import { PostmanNoticeModal } from "./PostmanNoticeModal";

const EXPIRED_ACK_STORAGE_KEY = "ongi.postman.expired-ack";
const REMINDER_DISMISS_STORAGE_KEY = "ongi.postman.reminder-dismissed";
const MAX_UNWRITTEN_LETTERS = 4;

function readAcknowledgedExpiredKeys(): Set<string> {
  try {
    if (typeof window === "undefined") return new Set();
    const raw = window.localStorage.getItem(EXPIRED_ACK_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((v): v is string => typeof v === "string"))
      : new Set();
  } catch {
    return new Set();
  }
}

function writeAcknowledgedExpiredKeys(keys: Set<string>) {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        EXPIRED_ACK_STORAGE_KEY,
        JSON.stringify([...keys].slice(-100)),
      );
    }
  } catch {
    /* ignore storage failures */
  }
}

function readReminderDismissed(account: string): boolean {
  try {
    if (typeof window === "undefined") return false;
    return (
      window.sessionStorage.getItem(
        `${REMINDER_DISMISS_STORAGE_KEY}:${account}`,
      ) === "1"
    );
  } catch {
    return false;
  }
}

function writeReminderDismissed(account: string) {
  try {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(
        `${REMINDER_DISMISS_STORAGE_KEY}:${account}`,
        "1",
      );
    }
  } catch {
    /* ignore storage failures */
  }
}

type ReplyCameraMode =
  | null
  | { kind: "capture" }
  | { kind: "append" }
  | { kind: "retake"; pageId: string; pageNumber: number };

function formatLetterDate(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  const d = new Date(ms + 9 * 3600 * 1000);
  const yy = String(d.getUTCFullYear()).slice(-2);
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yy}.${mm}.${dd}.`;
}

function formatMonthDay(iso: string, trailingDot = false): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  const d = new Date(ms + 9 * 3600 * 1000);
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return trailingDot ? `${mm}.${dd}.` : `${mm}.${dd}`;
}

function previewExcerpt(text: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  if (!line) return "편지 내용을 눌러 확인해 주세요.";
  return line.length > 100 ? `${line.slice(0, 100)}...` : line;
}

function DocumentIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="8" y1="13" x2="16" y2="13" />
      <line x1="8" y1="17" x2="13" y2="17" />
    </svg>
  );
}

function ChevronRightIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5.25 3.25L9 7L5.25 10.75"
        stroke="#6E6A60"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3.25 5.25L7 9L10.75 5.25"
        stroke="#1A1A1A"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BackArrowIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M15 6L9 12L15 18"
        stroke="#1A1A1A"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LockIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="4" y="11" width="16" height="10" rx="2" ry="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function minePriority(status: Letter["status"]): number {
  if (status === "revision") return 0;
  if (status === "claimed" || status === "assignment_pending") return 1;
  return 2;
}

export function PostmanPage({ account }: { account: string }) {
  const { state, data } = usePrototype();
  const task = useTask();
  const captureLimits = useCaptureLimits(apiMode());
  const [tab, setTab] = useState<"choose" | "mine">("choose");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("old");
  const [selected, setSelected] = useState("");
  const [claimedModal, setClaimedModal] = useState<Letter | null>(null);
  const [detailMode, setDetailMode] = useState<"text" | "copy">("text");
  const [upload, setUpload] = useState("");
  const [cameraMode, setCameraMode] = useState<ReplyCameraMode>(null);
  const [fileEditorOpen, setFileEditorOpen] = useState(false);
  const [fileReplacementId, setFileReplacementId] = useState<string | null>(
    null,
  );
  const [guide, setGuide] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const [release, setRelease] = useState("");
  const [completeInfo, setCompleteInfo] = useState<{
    collectedDate: string;
    submittedDate: string;
    pageCount: number;
  } | null>(null);
  const [failure, setFailure] = useState(false);
  const [fullModalOpen, setFullModalOpen] = useState(false);
  const [ackExpiredKeys, setAckExpiredKeys] = useState<Set<string>>(() =>
    readAcknowledgedExpiredKeys(),
  );
  const [reminderDismissed, setReminderDismissed] = useState<boolean>(() =>
    readReminderDismissed(account),
  );
  useEffect(() => {
    setReminderDismissed(readReminderDismissed(account));
  }, [account]);
  const [drafts, save, error, draftReady, draftBlocked] = useEncryptedDraft<
    Record<string, Page[]>
  >(postmanDraftStore, "ongi.prototype.reply-drafts", {});
  const draftKey = `${account}/${upload}`;
  const pages = drafts[draftKey] ?? [];
  const savePages = (nextPages: Page[]) => {
    const nextDrafts = { ...drafts };
    if (nextPages.length > 0) {
      nextDrafts[draftKey] = nextPages;
    } else {
      delete nextDrafts[draftKey];
    }
    save(nextDrafts);
  };

  const availableForAccount = availableLetters(state, account);
  const categoryCounts = summarizeAvailableCategories(availableForAccount);
  const effectiveCategory = categoryCounts.some((c) => c.name === category)
    ? category
    : "";

  const available = availableForAccount
    .filter(
      (l) =>
        !effectiveCategory || letterCategoryTags(l).includes(effectiveCategory),
    )
    .sort((a, b) =>
      sort === "old"
        ? a.receivedAt.localeCompare(b.receivedAt)
        : b.receivedAt.localeCompare(a.receivedAt),
    );

  const mine = state.letters
    .filter((l) => l.postmanId === account)
    .sort((a, b) => {
      const diff = minePriority(a.status) - minePriority(b.status);
      if (diff !== 0) return diff;
      return b.receivedAt.localeCompare(a.receivedAt);
    });
  const mineSummary = summarizePostmanMine(mine);
  const effectiveNowIso = apiMode() ? new Date().toISOString() : state.now;
  const autoReleasedNotice = findAutoReleasedNotice(
    state.letters,
    account,
    ackExpiredKeys,
  );
  const reminderNotice = findPostmanReminder(
    state.letters,
    account,
    effectiveNowIso,
  );

  function acknowledgeExpired(goToChoose: boolean) {
    if (autoReleasedNotice) {
      const next = new Set(ackExpiredKeys);
      for (const key of autoReleasedNotice.keys) next.add(key);
      writeAcknowledgedExpiredKeys(next);
      setAckExpiredKeys(next);
    }
    if (goToChoose) setTab("choose");
  }

  function dismissReminder(goToMine: boolean) {
    writeReminderDismissed(account);
    setReminderDismissed(true);
    if (goToMine) setTab("mine");
  }

  const letter = state.letters.find((l) => l.id === selected);
  const uploadLetter = state.letters.find((l) => l.id === upload);
  const uploadRevisionReply =
    uploadLetter?.status === "revision"
      ? state.replies.find(
          (r) =>
            r.letterId === uploadLetter.id &&
            r.postmanId === account &&
            r.status === "revision",
        )
      : undefined;

  function openLetterDetail(id: string) {
    setDetailMode("text");
    setSelected(id);
    const target = state.letters.find((l) => l.id === id);
    if (
      target &&
      target.postmanId === account &&
      ["claimed", "revision"].includes(target.status)
    ) {
      void data.openLetter({ id, postmanId: account });
    }
  }

  function startReplyFlow(letterId: string) {
    setUpload(letterId);
    setSendFailed(false);
    setFileEditorOpen(false);
    const existing = drafts[`${account}/${letterId}`] ?? [];
    if (existing.length === 0) {
      setCameraMode({ kind: "capture" });
    } else {
      setCameraMode(null);
    }
  }

  async function submit() {
    if (!upload || !uploadLetter || pages.length === 0) return;
    setSending(true);
    setSendFailed(false);
    const pageCount = pages.length;
    const folder = state.folders.find((f) => f.id === uploadLetter.folderId);
    const collectedIso = folder?.collectedAt || uploadLetter.receivedAt;
    const submittedIso = apiMode() ? new Date().toISOString() : state.now;
    const summary = {
      collectedDate: formatMonthDay(collectedIso, true),
      submittedDate: formatMonthDay(submittedIso, false),
      pageCount,
    };
    const ok = await task.run(
      async () => {
        await data.submitReply({
          id: upload,
          postmanId: account,
          pages,
          guidelines: true,
        });
      },
      "답장을 제출했습니다.",
      failure,
    );
    setSending(false);
    if (ok) {
      const nextDrafts = { ...drafts };
      delete nextDrafts[draftKey];
      save(nextDrafts);
      setCompleteInfo(summary);
      setUpload("");
      setCameraMode(null);
      setFileEditorOpen(false);
      setTab("mine");
    } else {
      setFailure(false);
      setSendFailed(true);
    }
  }

  if (draftBlocked)
    return (
      <main className="mobile-frame">
        <h1>임시 보관 자료를 확인해 주세요</h1>
        <p role="alert">{error}</p>
        <Button onClick={() => window.location.reload()}>다시 불러오기</Button>
      </main>
    );
  if (!draftReady) return <p role="status">암호화 초안을 확인하고 있어요…</p>;

  // P-05: Full-screen writing guidelines page
  if (guide) {
    return <PostmanGuidelineView onBack={() => setGuide(false)} />;
  }

  // P-02: Full-screen letter detail (Text / Copy toggle)
  if (letter) {
    const canChoose = availableForAccount.some((item) => item.id === letter.id);
    const canRead = canChoose || canReadAssignedLetter(letter, account);
    const photoPages = letter.pages.filter(
      (p) => !p.src.startsWith("data:text/plain"),
    );

    return (
      <div className="mobile-frame postman-page postman-p02">
        <div className="p02-topbar">
          <button
            type="button"
            className="p02-close-btn"
            aria-label="목록으로 돌아가기"
            onClick={() => setSelected("")}
          >
            <BackArrowIcon />
          </button>
          <strong className="p02-date">
            {formatLetterDate(letter.receivedAt)}
          </strong>
          <span className="p02-topbar-spacer" aria-hidden="true" />
        </div>

        <div className="postman-scroll-body p02-body">
          <div
            className="tabs postman-segmented-tabs p02-segmented-tabs"
            role="tablist"
            aria-label="편지 보기 방식"
          >
            <button
              type="button"
              role="tab"
              aria-selected={detailMode === "text"}
              className={detailMode === "text" ? "active" : ""}
              onClick={() => setDetailMode("text")}
            >
              텍스트
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={detailMode === "copy"}
              className={detailMode === "copy" ? "active" : ""}
              onClick={() => setDetailMode("copy")}
            >
              사본
            </button>
          </div>

          <div className="p02-content">
            <div className="p02-meta">
              <span className="postman-category-chip">{letter.category}</span>
              <span className="p02-waiting-chip">
                답장 기다린 지 {waitingDays(letter, state.now)}일
              </span>
            </div>

            {!canRead ? (
              <p className="notice">
                이 브라우저에서 확인할 수 없는 편지입니다.
              </p>
            ) : detailMode === "text" ? (
              <div className="p02-letter-paper">
                {letter.text.trim() ? (
                  <p className="p02-letter-text">{letter.text}</p>
                ) : (
                  <p className="muted">
                    텍스트 변환 내용이 아직 없어요. 상단 ‘사본’ 탭에서 편지
                    사진을 확인해 주세요.
                  </p>
                )}
              </div>
            ) : (
              <div
                className="p02-copy-list"
                onContextMenu={(e) => e.preventDefault()}
              >
                {photoPages.length > 0 ? (
                  photoPages.map((page, idx) => (
                    <figure className="p02-copy-item" key={page.id}>
                      <img
                        src={page.src}
                        alt={`고민 편지 사본 ${idx + 1}장`}
                        draggable={false}
                      />
                      {photoPages.length > 1 && (
                        <figcaption>{idx + 1}장</figcaption>
                      )}
                    </figure>
                  ))
                ) : (
                  <div className="p02-letter-paper">
                    <p className="muted">
                      표시할 이미지 사본이 없어요. ‘텍스트’ 탭에서 내용을 확인해
                      주세요.
                    </p>
                  </div>
                )}
              </div>
            )}

            <p className="p02-privacy-note">
              <LockIcon size={14} />
              <span>사본은 저장·캡처할 수 없어요</span>
            </p>
          </div>

          <TaskFeedback {...task} message="" />
        </div>

        {canChoose && (
          <footer className="p02-footer">
            <button
              type="button"
              className="p02-claim-btn"
              disabled={task.busy}
              onClick={async () => {
                if (mineSummary.toWrite >= MAX_UNWRITTEN_LETTERS) {
                  setFullModalOpen(true);
                  return;
                }
                if (
                  await task.run(
                    () =>
                      data.requestLetter({
                        id: letter.id,
                        postmanId: account,
                      }),
                    "내 답장함에 담았어요. 바로 원 사연을 읽고 답장을 등록할 수 있습니다.",
                  )
                ) {
                  setClaimedModal(letter);
                }
              }}
            >
              내 답장함에 담기
            </button>
          </footer>
        )}

        {claimedModal && (
          <div
            className="camera-dialog-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="내 답장함 이동 안내"
          >
            <div className="p02-claimed-modal">
              <div className="p02-modal-header">
                <button
                  type="button"
                  className="p02-modal-close"
                  aria-label="안내 닫기"
                  onClick={() => {
                    setClaimedModal(null);
                    setSelected("");
                  }}
                >
                  <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M6 6L18 18M18 6L6 18"
                      stroke="#1A1A1A"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              </div>

              <div className="p02-claimed-hero">
                <div className="p02-claimed-icon" aria-hidden="true">
                  <svg
                    width="52"
                    height="52"
                    viewBox="0 0 52 52"
                    fill="none"
                    aria-hidden="true"
                  >
                    <rect
                      x="5"
                      y="11"
                      width="42"
                      height="30"
                      rx="5"
                      fill="#FFF6C7"
                      stroke="#1A1A1A"
                      strokeWidth="2.4"
                    />
                    <path
                      d="M7 14L26 28.5L45 14"
                      stroke="#1A1A1A"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>

                <h2 className="p02-claimed-title">
                  이 편지를
                  <br />
                  ‘내 답장함’에 담았어요
                </h2>
              </div>

              <div className="p02-claimed-card">
                <strong>
                  {formatLetterDate(claimedModal.receivedAt)} 수거 ·{" "}
                  {claimedModal.category}
                </strong>
                <p>{previewExcerpt(claimedModal.text)}</p>
              </div>

              <ul className="p02-claimed-notes">
                <li>· 다른 우체부에게는 더 이상 보이지 않아요</li>
                <li>
                  · 작성 필요한 편지는 한 번에 최대 4통까지 담을 수 있어요
                </li>
                <li>
                  · 2주 뒤 리마인드, 3주 동안 답장하지 않으면 편지함으로
                  돌아가요
                </li>
              </ul>

              <button
                type="button"
                className="p02-claimed-cta"
                onClick={() => {
                  setClaimedModal(null);
                  setSelected("");
                  setTab("mine");
                }}
              >
                내 답장함으로 가기
              </button>
            </div>
          </div>
        )}
        {fullModalOpen && (
          <PostmanNoticeModal
            kind="full"
            onPrimary={() => {
              setFullModalOpen(false);
              setSelected("");
              setTab("mine");
            }}
            onDismiss={() => setFullModalOpen(false)}
          />
        )}
      </div>
    );
  }

  // Full-screen sending view while submitting reply
  if (sending) {
    return <PostmanSendingView pageCount={pages.length} />;
  }

  // P-08: Full-screen reply submission complete view
  if (completeInfo) {
    return (
      <>
        {error && (
          <p className="notice error camera-storage-warning" role="alert">
            {error}
          </p>
        )}
        <PostmanCompleteView
          collectedDate={completeInfo.collectedDate}
          submittedDate={completeInfo.submittedDate}
          pageCount={completeInfo.pageCount}
          onGoHome={() => {
            setCompleteInfo(null);
            setTab("choose");
          }}
          onChooseAnother={() => {
            setCompleteInfo(null);
            setCategory("");
            setTab("choose");
          }}
        />
      </>
    );
  }

  // P-06 (Camera) & P-07 (Reply Review & Submit)
  if (upload && uploadLetter) {
    return (
      <>
        {error && (
          <p className="notice error camera-storage-warning" role="alert">
            {error}
          </p>
        )}
        <PostmanReplyReviewView
          letter={uploadLetter}
          letterDate={formatLetterDate(uploadLetter.receivedAt)}
          revisionReply={uploadRevisionReply}
          pages={pages}
          busy={task.busy}
          failure={failure}
          onFailureChange={setFailure}
          onBack={() => {
            if (!task.busy) {
              setUpload("");
              setCameraMode(null);
              setFileEditorOpen(false);
              setSendFailed(false);
            }
          }}
          maxPages={captureLimits.maxPages}
          onAddByCamera={() => setCameraMode({ kind: "append" })}
          onRetakePage={(pageId, pageNumber) =>
            setCameraMode({ kind: "retake", pageId, pageNumber })
          }
          onAddByFile={() => {
            setFileReplacementId(null);
            setFileEditorOpen(true);
          }}
          onDeletePage={(pageId) =>
            savePages(pages.filter((page) => page.id !== pageId))
          }
          onSubmit={() => {
            void submit();
          }}
        />

        <CameraCaptureFlow
          open={cameraMode !== null}
          title={
            uploadLetter.status === "revision" ? "답장 다시 촬영" : "답장 촬영"
          }
          itemLabel="답장"
          totalSavedCount={pages.length}
          continuousBatch={false}
          existingPhotos={cameraMode?.kind === "append" ? pages : undefined}
          retakePageNumber={
            cameraMode?.kind === "retake" ? cameraMode.pageNumber : undefined
          }
          guideTooltip="사각 프레임에 답장이 들어오게 찍어 주세요"
          maxCaptureDimension={2048}
          maxPhotos={captureLimits.maxPages}
          maxFileBytes={captureLimits.maxFileBytes}
          onSave={(photos) => {
            if (cameraMode?.kind === "retake" && photos[0]) {
              savePages(
                pages.map((p) => (p.id === cameraMode.pageId ? photos[0] : p)),
              );
            } else {
              savePages([...pages, ...photos]);
            }
            setCameraMode(null);
          }}
          onClose={() => {
            setCameraMode(null);
            if (pages.length === 0) {
              setUpload("");
            }
          }}
          onFallbackToFile={() => {
            setFileReplacementId(
              cameraMode?.kind === "retake" ? cameraMode.pageId : null,
            );
            setCameraMode(null);
            setFileEditorOpen(true);
          }}
        />

        {fileEditorOpen && (
          <Modal
            title="답장 파일 · 텍스트 추가"
            onClose={() => setFileEditorOpen(false)}
          >
            <PrototypePageEditor
              pages={
                fileReplacementId
                  ? pages.filter((p) => p.id === fileReplacementId)
                  : pages
              }
              onChange={(next) => {
                if (fileReplacementId) {
                  if (next[0])
                    savePages(
                      pages.map((p) =>
                        p.id === fileReplacementId ? next[0] : p,
                      ),
                    );
                  setFileReplacementId(next[0]?.id ?? fileReplacementId);
                } else savePages(next);
              }}
              singleReplacement={fileReplacementId !== null}
              reply
            />
            <Button variant="primary" onClick={() => setFileEditorOpen(false)}>
              확인 ({pages.length}장)
            </Button>
          </Modal>
        )}

        {sendFailed && (
          <Modal title="전송하지 못했어요" onClose={() => setSendFailed(false)}>
            <p className="muted">
              네트워크 상태를 확인한 뒤 다시 보내 주세요. 촬영한 {pages.length}
              장은 기기에 임시 보관되어 있어요.
            </p>
            <TaskFeedback {...task} message="" />
            <div className="row">
              <Button onClick={() => setSendFailed(false)}>닫기</Button>
              <Button
                variant="primary"
                disabled={task.busy}
                onClick={() => {
                  void submit();
                }}
              >
                다시 보내기
              </Button>
            </div>
          </Modal>
        )}
      </>
    );
  }

  return (
    <div className="mobile-frame postman-page postman-main-page">
      <div className="postman-top-tabs" role="tablist" aria-label="우체부 메뉴">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "choose"}
          className={`postman-top-tab ${tab === "choose" ? "active" : ""}`}
          onClick={() => setTab("choose")}
        >
          <span>고민 편지 고르기</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "mine"}
          className={`postman-top-tab ${tab === "mine" ? "active" : ""}`}
          onClick={() => setTab("mine")}
        >
          <span>내 답장함</span>
          <span
            className={`postman-tab-count ${tab === "mine" ? "active" : ""}`}
          >
            {mine.length}
          </span>
        </button>
      </div>

      <div className="postman-scroll-body postman-p01-body">
        <TaskFeedback {...task} message="" />

        {tab === "choose" ? (
          <>
            <header className="postman-header">
              <h1>
                답장을 기다리는
                <br />
                고민 편지예요
              </h1>
            </header>

            <div
              className="postman-chip-row"
              role="group"
              aria-label="카테고리 필터"
            >
              <button
                type="button"
                className={`postman-filter-chip ${effectiveCategory === "" ? "active" : ""}`}
                onClick={() => setCategory("")}
              >
                <span>전체</span>
                <span className="postman-filter-chip-count">
                  {availableForAccount.length}
                </span>
              </button>
              {categoryCounts.map(({ name, count }) => (
                <button
                  key={name}
                  type="button"
                  className={`postman-filter-chip ${effectiveCategory === name ? "active" : ""}`}
                  onClick={() => setCategory(name)}
                >
                  <span>{name}</span>
                  <span className="postman-filter-chip-count">{count}</span>
                </button>
              ))}
            </div>

            <div className="postman-list-section">
              <div className="postman-list-meta">
                <span className="postman-count-label">
                  {available.length}통
                </span>
                <label className="postman-sort-wrap">
                  <select
                    aria-label="정렬 기준"
                    className="postman-sort-select"
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    <option value="old">오래 기다린 순</option>
                    <option value="new">최근 접수 순</option>
                  </select>
                  <ChevronDownIcon />
                </label>
              </div>

              {!available.length && (
                <Empty>현재 선택할 수 있는 편지가 없어요.</Empty>
              )}

              <div className="postman-letter-list">
                {available.map((l) => (
                  <button
                    type="button"
                    key={l.id}
                    className="postman-letter-card"
                    onClick={() => {
                      if (mineSummary.toWrite >= MAX_UNWRITTEN_LETTERS) {
                        setFullModalOpen(true);
                        return;
                      }
                      openLetterDetail(l.id);
                    }}
                  >
                    <div className="postman-card-top">
                      <div className="postman-card-meta">
                        <strong className="postman-card-date">
                          {formatLetterDate(l.receivedAt)}
                        </strong>
                        <span className="postman-category-chip">
                          {letterCategoryTags(l)[0]}
                        </span>
                        {l.decision === "risk" && (
                          <Badge tone="warning">고위험군</Badge>
                        )}
                      </div>
                      <span className="postman-waiting-days">
                        기다린 지 {waitingDays(l, state.now)}일
                      </span>
                    </div>
                    <p className="postman-card-excerpt">
                      {previewExcerpt(l.text)}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="postman-mine-screen">
            <header className="postman-header">
              <h1>
                손편지로 답장을
                <br />써 주세요
              </h1>
              <div
                className="postman-mine-summary"
                role="region"
                aria-label="내 답장함 현황"
              >
                <div className="postman-mine-stat">
                  <span className="postman-mine-stat-label">작성 필요</span>
                  <strong
                    className={`postman-mine-stat-value ${mineSummary.toWrite > 0 ? "accent" : ""}`}
                  >
                    {mineSummary.toWrite}통
                  </strong>
                </div>
                <span
                  className="postman-mine-stat-divider"
                  aria-hidden="true"
                />
                <div className="postman-mine-stat">
                  <span className="postman-mine-stat-label">작성 완료</span>
                  <strong
                    className={`postman-mine-stat-value ${mineSummary.completed > 0 ? "done" : ""}`}
                  >
                    {mineSummary.completed}통
                  </strong>
                </div>
              </div>
            </header>

            <div className="postman-mine-content">
              {!mine.length && (
                <Empty>선택한 편지가 없어요. 고민 편지를 골라 주세요.</Empty>
              )}

              <div className="postman-mine-list">
                {mine.map((l) => {
                  const reply =
                    state.replies.find(
                      (r) =>
                        r.letterId === l.id &&
                        r.postmanId === account &&
                        r.status === "revision",
                    ) ??
                    state.replies
                      .filter(
                        (r) => r.letterId === l.id && r.postmanId === account,
                      )
                      .at(-1);
                  const isDone = ["review", "shipping"].includes(l.status);
                  const isRevision = l.status === "revision";

                  return (
                    <div
                      key={l.id}
                      className={`postman-mine-card ${isRevision ? "revision" : "writing"}`}
                    >
                      <div className="postman-mine-card-top-group">
                        <div className="postman-card-top">
                          <div className="postman-card-meta">
                            <strong className="postman-card-date">
                              {formatLetterDate(l.receivedAt)}
                            </strong>
                            <span className="postman-mine-category-chip">
                              {letterCategoryTags(l)[0]}
                            </span>
                          </div>
                          {isDone ? (
                            <Badge>답장 완료</Badge>
                          ) : l.status === "assignment_pending" ? (
                            <Badge>{statusLabels[l.status]}</Badge>
                          ) : null}
                        </div>

                        {isRevision ? (
                          <div className="postman-revision-box">
                            <p className="postman-revision-title">
                              <span
                                className="postman-revision-dot"
                                aria-hidden="true"
                              >
                                <svg
                                  width="12"
                                  height="12"
                                  viewBox="0 0 12 12"
                                  fill="none"
                                  aria-hidden="true"
                                >
                                  <path
                                    d="M6 3V6.6"
                                    stroke="#FFFFFF"
                                    strokeWidth="1.6"
                                    strokeLinecap="round"
                                  />
                                  <circle
                                    cx="6"
                                    cy="9"
                                    r="0.85"
                                    fill="#FFFFFF"
                                  />
                                </svg>
                              </span>
                              <span>
                                수정 요청
                                {reply?.feedbackIssues[0]
                                  ? ` · ${reply.feedbackIssues[0]}`
                                  : ""}
                              </span>
                            </p>
                            {reply?.feedbackIssues &&
                              reply.feedbackIssues.length > 1 && (
                                <ul
                                  className="postman-revision-list"
                                  aria-label="수정 요청 항목"
                                >
                                  {reply.feedbackIssues.map((issue) => (
                                    <li key={issue}>{issue}</li>
                                  ))}
                                </ul>
                              )}
                            {reply?.message.trim() ? (
                              <p className="postman-revision-message">
                                “{reply.message}”
                              </p>
                            ) : (
                              !reply?.feedbackIssues?.length && (
                                <p className="postman-revision-message">
                                  직원이 답장 수정을 요청했어요. 내용을 확인해
                                  다시 촬영해 주세요.
                                </p>
                              )
                            )}
                          </div>
                        ) : (
                          <div className="postman-mine-excerpt-row">
                            <p className="postman-mine-excerpt">
                              {previewExcerpt(l.text)}
                            </p>
                            <button
                              type="button"
                              className="postman-text-link"
                              disabled={!canReadAssignedLetter(l, account)}
                              onClick={() => openLetterDetail(l.id)}
                            >
                              고민 다시 보기
                            </button>
                          </div>
                        )}
                      </div>

                      {l.status === "assignment_pending" && (
                        <p className="notice">
                          이전 선택 정보에 불명확한 기록이 있습니다. 직원의
                          우체부 선택 현황에서 기록을 확인해 주세요.
                        </p>
                      )}

                      {canReadAssignedLetter(l, account) &&
                        (isRevision ? (
                          <button
                            type="button"
                            className="postman-full-btn"
                            onClick={() => startReplyFlow(l.id)}
                          >
                            다시 촬영 · 재전송하기
                          </button>
                        ) : l.status === "claimed" ? (
                          <div className="postman-action-row">
                            <button
                              type="button"
                              className="postman-giveup-btn"
                              onClick={() => setRelease(l.id)}
                            >
                              포기
                            </button>
                            <button
                              type="button"
                              className="postman-primary-btn"
                              onClick={() => startReplyFlow(l.id)}
                            >
                              답장 촬영 · 전송하기
                            </button>
                          </div>
                        ) : null)}

                      {isDone && (
                        <p className="muted postman-done-note">
                          {l.status === "review"
                            ? "온기 직원이 검수 중이에요."
                            : "검수가 완료되어 발송 대기 중이에요."}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                className="postman-guide-row"
                onClick={() => setGuide(true)}
              >
                <DocumentIcon />
                <span className="postman-guide-label">
                  답장 작성 가이드라인
                </span>
                <ChevronRightIcon />
              </button>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="notice error">
            {error}
          </p>
        )}
      </div>

      {fullModalOpen ? (
        <PostmanNoticeModal
          kind="full"
          onPrimary={() => {
            setFullModalOpen(false);
            setSelected("");
            setTab("mine");
          }}
          onDismiss={() => setFullModalOpen(false)}
        />
      ) : !release && autoReleasedNotice ? (
        <PostmanNoticeModal
          kind="expired"
          count={autoReleasedNotice.count}
          onPrimary={() => acknowledgeExpired(true)}
          onDismiss={() => acknowledgeExpired(false)}
        />
      ) : !release && reminderNotice && !reminderDismissed ? (
        <PostmanNoticeModal
          kind="reminder"
          remainingDays={reminderNotice.remainingDays}
          count={reminderNotice.count}
          onPrimary={() => dismissReminder(true)}
          onDismiss={() => dismissReminder(false)}
        />
      ) : null}

      {release && (
        <Modal title="답장 작성을 그만둘까요?" onClose={() => setRelease("")}>
          <p>편지는 다른 우체부가 선택할 수 있도록 목록으로 돌아갑니다.</p>
          <TaskFeedback {...task} message="" />
          <Button
            variant="danger"
            disabled={task.busy}
            onClick={async () => {
              if (
                await task.run(() =>
                  data.releaseLetter({ id: release, postmanId: account }),
                )
              ) {
                setRelease("");
              }
            }}
          >
            답장 포기 확인
          </Button>
        </Modal>
      )}
    </div>
  );
}
