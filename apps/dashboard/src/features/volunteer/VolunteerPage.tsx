import { apiMode } from "../prototype/api-mode";
import { useEffect, useRef, useState } from "react";
import type { BatchReceipt, LetterDraft, Page } from "../prototype/model";
import { createLetterDraft } from "../prototype/model";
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
import { VolunteerReadyView } from "./VolunteerReadyView";
import { VolunteerReviewList } from "./VolunteerReviewList";
import { VolunteerSendingView } from "./VolunteerSendingView";
import { VolunteerCompleteView } from "./VolunteerCompleteView";
import {
  VOLUNTEER_REGIONS,
  filterMailboxes,
  formatVolunteerLocation,
  isSearchableMailboxRegion,
  isVolunteerRegion,
  mailboxesForRegion,
} from "./mailboxes";

export { VOLUNTEER_REGIONS };

interface Draft {
  region: string;
  mailbox?: string;
  collectedAt: string;
  letters: LetterDraft[];
  pages: Page[];
  receipt?: BatchReceipt;
}

type VolunteerScreen = "region" | "ready" | "review" | "sending" | "complete";

const REGION_STORAGE_KEY = "ongi.volunteer.remembered-region";
const MAILBOX_STORAGE_KEY = "ongi.volunteer.remembered-mailbox";

function readRememberedRegion(): string {
  try {
    if (typeof window === "undefined") return "";
    const saved = window.localStorage.getItem(REGION_STORAGE_KEY) ?? "";
    return isVolunteerRegion(saved) ? saved : "";
  } catch {
    return "";
  }
}

function writeRememberedRegion(region: string) {
  try {
    if (typeof window !== "undefined" && region) {
      window.localStorage.setItem(REGION_STORAGE_KEY, region);
    }
  } catch {
    /* ignore storage failures */
  }
}

function readRememberedMailbox(region: string): string {
  try {
    if (typeof window === "undefined" || !region) return "";
    const saved = window.localStorage.getItem(MAILBOX_STORAGE_KEY) ?? "";
    return mailboxesForRegion(region).includes(saved) ? saved : "";
  } catch {
    return "";
  }
}

function writeRememberedMailbox(mailbox: string) {
  try {
    if (typeof window !== "undefined") {
      if (mailbox) window.localStorage.setItem(MAILBOX_STORAGE_KEY, mailbox);
      else window.localStorage.removeItem(MAILBOX_STORAGE_KEY);
    }
  } catch {
    /* ignore storage failures */
  }
}

function ChevronDownIcon({ rotated }: { rotated?: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      className={`v01-chevron ${rotated ? "open" : ""}`}
      aria-hidden="true"
    >
      <path
        d="M4 6L8 10L12 6"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3.75 9.5L7.25 13L14.25 5.5"
        stroke="#1A1A1A"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function VolunteerPage({ name }: { name: string }) {
  const { state, data } = usePrototype();
  const task = useTask();
  const initialRegion = readRememberedRegion();
  const [storedDraft, save, error] = useStoredState<Draft>(
    "ongi.prototype.volunteer-draft",
    {
      region: initialRegion,
      mailbox: readRememberedMailbox(initialRegion),
      collectedAt: currentKstDateTimeLocal(apiMode() ? undefined : state.now),
      letters: [],
      pages: [],
    },
    !apiMode(),
  );

  // If no region has been explicitly remembered yet and there are no unsent letters,
  // ignore any legacy default region left in old draft storage so V-01 starts unselected.
  const rememberedRegion = readRememberedRegion();
  const rawRegion =
    rememberedRegion ||
    (storedDraft.letters.length > 0 ? storedDraft.region : "");
  const effectiveRegion = isVolunteerRegion(rawRegion) ? rawRegion : "";
  const validMailboxes = mailboxesForRegion(effectiveRegion);
  const candidateMailbox =
    storedDraft.mailbox || readRememberedMailbox(effectiveRegion);
  const effectiveMailbox = validMailboxes.includes(candidateMailbox)
    ? candidateMailbox
    : "";
  const draft: Draft =
    storedDraft.region === effectiveRegion &&
    (storedDraft.mailbox ?? "") === effectiveMailbox
      ? storedDraft
      : { ...storedDraft, region: effectiveRegion, mailbox: effectiveMailbox };

  const [screen, setScreen] = useState<VolunteerScreen>(() =>
    draft.receipt ? "complete" : "region",
  );
  const [regionOpen, setRegionOpen] = useState(false);
  const [mailboxOpen, setMailboxOpen] = useState(false);
  const [mailboxQuery, setMailboxQuery] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [editor, setEditor] = useState(false);
  const [editing, setEditing] = useState<string>();
  const [sendFailed, setSendFailed] = useState(false);
  const hydratedRef = useRef(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const mailboxDropdownRef = useRef<HTMLDivElement>(null);
  const mailboxSearchInputRef = useRef<HTMLInputElement>(null);

  const patch = (value: Partial<Draft>) => save({ ...draft, ...value });

  function openCapture() {
    setRegionOpen(false);
    setEditing(undefined);
    patch({ pages: [] });
    setCameraOpen(true);
  }

  function inspectLetter(letter: LetterDraft) {
    patch({ pages: letter.pages });
    setEditing(letter.id);
    setEditor(true);
  }

  function deleteLetter(letterId: string) {
    const remaining = draft.letters.filter((x) => x.id !== letterId);
    patch({ letters: remaining });
    if (remaining.length === 0 && screen === "review") {
      setScreen("ready");
    }
  }

  // Close region / mailbox dropdown on outside click or Escape
  useEffect(() => {
    if (!regionOpen && !mailboxOpen) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (
        regionOpen &&
        dropdownRef.current &&
        !dropdownRef.current.contains(target)
      ) {
        setRegionOpen(false);
      }
      if (
        mailboxOpen &&
        mailboxDropdownRef.current &&
        !mailboxDropdownRef.current.contains(target)
      ) {
        setMailboxOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setRegionOpen(false);
        setMailboxOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [regionOpen, mailboxOpen]);

  useEffect(() => {
    if (mailboxOpen && isSearchableMailboxRegion(draft.region)) {
      mailboxSearchInputRef.current?.focus();
    }
  }, [mailboxOpen, draft.region]);

  function selectRegion(region: string) {
    const nextMailbox = mailboxesForRegion(region).includes(draft.mailbox ?? "")
      ? (draft.mailbox ?? "")
      : "";
    writeRememberedRegion(region);
    writeRememberedMailbox(nextMailbox);
    patch({ region, mailbox: nextMailbox });
    setRegionOpen(false);
    setMailboxQuery("");
    setMailboxOpen(false);
  }

  function selectMailbox(mailbox: string) {
    writeRememberedMailbox(mailbox);
    patch({ mailbox });
    setMailboxQuery("");
    setMailboxOpen(false);
  }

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
        mailbox: restored.mailbox || draft.mailbox || "",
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
        mailbox: draft.mailbox,
        collectedAt: draft.collectedAt,
        letters: draft.letters,
      });
    } else {
      void clearEncryptedDraft();
    }
  }, [draft.collectedAt, draft.letters, draft.mailbox, draft.region]);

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
    if (!draft.letters.length || !draft.region || !draft.mailbox) return;
    const returnScreen: VolunteerScreen =
      screen === "ready" ? "ready" : "review";
    setSendFailed(false);
    setScreen("sending");

    // Automatically record intake time upon upload (manual collectedAt input removed)
    const uploadedIso = apiMode() ? new Date().toISOString() : state.now;
    const uploadedKst = currentKstDateTimeLocal(uploadedIso);

    let receipt: BatchReceipt | undefined;
    const ok = await task.run(async () => {
      receipt = await data.uploadBatch({
        region: formatVolunteerLocation(draft.region, draft.mailbox),
        collectedAt: uploadedIso,
        volunteer: name,
        letters: draft.letters,
      });
    }, "묶음 전송을 완료했습니다.");

    if (ok && receipt) {
      await clearEncryptedDraft();
      save({
        ...draft,
        collectedAt: uploadedKst,
        letters: [],
        pages: [],
        receipt,
      });
      setScreen("complete");
    } else {
      setScreen(returnScreen);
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
    setScreen("region");
  }

  // V-06: Sending screen
  if (screen === "sending") {
    return <VolunteerSendingView letterCount={draft.letters.length} />;
  }

  const displayLocation = formatVolunteerLocation(draft.region, draft.mailbox);
  const searchableMailbox = isSearchableMailboxRegion(draft.region);
  const filteredMailboxes = filterMailboxes(
    draft.region,
    searchableMailbox ? mailboxQuery : "",
  );

  // V-07: Complete screen (keep region, reset collectedAt on "처음으로", hide letter codes)
  if (screen === "complete" || draft.receipt) {
    const complete = draft.receipt;
    const latest = complete?.folder;
    return (
      <VolunteerCompleteView
        region={latest?.region ?? displayLocation}
        collectedAt={latest?.collectedAt ?? draft.collectedAt}
        letterCount={complete?.letterIds.length ?? 0}
        onResetToHome={resetToHome}
      />
    );
  }

  const canProceed = Boolean(draft.region && draft.mailbox);

  return (
    <>
      {screen === "ready" ? (
        /* V-01-3: Capture entry & temporary saved letters (0명 / N명) */
        <VolunteerReadyView
          region={displayLocation}
          letters={draft.letters}
          busy={task.busy}
          onBackToRegion={() => setScreen("region")}
          onStartCapture={openCapture}
          onInspectLetter={inspectLetter}
          onDeleteLetter={deleteLetter}
          onSubmitBatch={() => {
            void send();
          }}
        />
      ) : screen === "review" ? (
        /* V-04: Captured letter batch review list (with "+ 더 찍기") */
        <VolunteerReviewList
          region={displayLocation}
          letters={draft.letters}
          busy={task.busy}
          onBack={() => setScreen("ready")}
          onChangeRegion={() => setScreen("region")}
          onAddMore={openCapture}
          onInspectLetter={inspectLetter}
          onDeleteLetter={deleteLetter}
          onSubmitBatch={() => {
            void send();
          }}
        />
      ) : (
        /* V-01-1 / V-01-2: Region & mailbox selection before V-01-3 */
        <div className="mobile-frame volunteer-page volunteer-v01">
          <div className="v01-body">
            <header className="v01-header">
              <h1 className="v01-title">
                먼저 수거 지역을
                <br />
                선택해 주세요
              </h1>
              <p className="v01-subtitle">
                고른 지역과 우체통은 다음에도 기억해 둘게요.
              </p>
            </header>

            <div className="v01-fields">
              <div className="v01-region-wrap" ref={dropdownRef}>
                <button
                  type="button"
                  className={`v01-region-trigger ${regionOpen ? "open" : ""}`}
                  aria-haspopup="listbox"
                  aria-expanded={regionOpen}
                  aria-label="수거 지역 선택"
                  onClick={() => {
                    setMailboxOpen(false);
                    setRegionOpen((v) => !v);
                  }}
                >
                  <span className="v01-region-label">
                    수거 지역 <span aria-hidden="true">*</span>
                  </span>
                  <span
                    className={`v01-region-value ${draft.region ? "selected" : ""}`}
                  >
                    {draft.region || "선택"}
                  </span>
                  <ChevronDownIcon rotated={regionOpen} />
                </button>

                {regionOpen && (
                  <div
                    className="v01-region-dropdown"
                    role="listbox"
                    aria-label="수거 지역 목록"
                  >
                    {VOLUNTEER_REGIONS.map((region) => {
                      const isSelected = draft.region === region;
                      return (
                        <button
                          key={region}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          className={`v01-region-option ${isSelected ? "selected" : ""}`}
                          onClick={() => selectRegion(region)}
                        >
                          <span className="v01-region-option-text">
                            {region}
                          </span>
                          {isSelected && <CheckIcon />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {draft.region && (
                <div className="v01-region-wrap" ref={mailboxDropdownRef}>
                  <button
                    type="button"
                    className={`v01-region-trigger ${mailboxOpen ? "open" : ""}`}
                    aria-haspopup="listbox"
                    aria-expanded={mailboxOpen}
                    aria-label="우체통 선택"
                    onClick={() => {
                      setRegionOpen(false);
                      setMailboxOpen((v) => !v);
                    }}
                  >
                    <span className="v01-region-label">
                      우체통 <span aria-hidden="true">*</span>
                    </span>
                    <span
                      className={`v01-region-value ${draft.mailbox ? "selected" : ""}`}
                    >
                      {draft.mailbox ||
                        (searchableMailbox ? "검색 또는 선택" : "선택")}
                    </span>
                    <ChevronDownIcon rotated={mailboxOpen} />
                  </button>

                  {mailboxOpen && (
                    <div
                      className="v01-region-dropdown"
                      role="listbox"
                      aria-label={`${draft.region} 우체통 목록`}
                    >
                      {searchableMailbox && (
                        <div className="v01-mailbox-search-wrap">
                          <input
                            ref={mailboxSearchInputRef}
                            type="search"
                            className="v01-mailbox-search"
                            value={mailboxQuery}
                            onChange={(e) => setMailboxQuery(e.target.value)}
                            placeholder="우체통 이름 검색 (예: 삼청, CGV)"
                            aria-label="우체통 이름 검색"
                          />
                        </div>
                      )}
                      {filteredMailboxes.length ? (
                        filteredMailboxes.map((mailbox) => {
                          const isSelected = draft.mailbox === mailbox;
                          return (
                            <button
                              key={mailbox}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              className={`v01-region-option ${isSelected ? "selected" : ""}`}
                              onClick={() => selectMailbox(mailbox)}
                            >
                              <span className="v01-region-option-text">
                                {mailbox}
                              </span>
                              {isSelected && <CheckIcon />}
                            </button>
                          );
                        })
                      ) : (
                        <p className="v01-mailbox-empty">
                          일치하는 우체통이 없어요.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="v01-spacer" aria-hidden="true" />

            {error && (
              <p role="alert" className="notice error">
                {error}
              </p>
            )}
          </div>

          <footer className="v01-footer">
            <button
              type="button"
              className={`v01-next-btn ${canProceed ? "active" : ""}`}
              disabled={!canProceed || task.busy}
              onClick={() => {
                setRegionOpen(false);
                setMailboxOpen(false);
                setScreen("ready");
              }}
            >
              다음
            </button>
          </footer>
        </div>
      )}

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
        latestSavedThumbSrc={
          draft.letters[draft.letters.length - 1]?.pages[0]?.src
        }
        continuousBatch={false}
        guideTooltip="사각 프레임에 편지가 들어오게 찍어 주세요"
        maxCaptureDimension={apiMode() ? 1600 : 1200}
        onSave={(photos) => {
          setCameraOpen(false);
          saveLetter(photos, { goToReview: true });
        }}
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
              onClick={() => saveLetter(draft.pages)}
            >
              {draft.pages.length}장 묶어서 편지 한 통 저장
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
