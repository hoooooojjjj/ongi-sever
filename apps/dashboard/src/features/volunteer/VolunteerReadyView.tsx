import type { LetterDraft } from "../prototype/model";
import { VolunteerLetterGrid } from "./VolunteerLetterGrid";

interface VolunteerReadyViewProps {
  region: string;
  letters: LetterDraft[];
  busy: boolean;
  onBackToRegion: () => void;
  onStartCapture: () => void;
  onAttachFile?: () => void;
  onInspectLetter: (letter: LetterDraft) => void;
  onDeleteLetter: (letterId: string) => void;
  onSubmitBatch: () => void;
}

function BackIcon() {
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

function CameraIcon() {
  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#1A1A1A"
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
      width="16"
      height="16"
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

/**
 * V-01-3: Capture entry & temporary saved letters screen (Figma 1321:883).
 * - 0 letters: capture card with "아직 촬영한 편지가 없어요" + disabled "업로드하기".
 * - N letters: same capture card padding without the empty subtitle + 3-column grid (no "+ 더 찍기") + active "업로드하기".
 */
export function VolunteerReadyView({
  region,
  letters,
  busy,
  onBackToRegion,
  onStartCapture,
  onAttachFile,
  onInspectLetter,
  onDeleteLetter,
  onSubmitBatch,
}: VolunteerReadyViewProps) {
  const count = letters.length;
  const hasLetters = count > 0;

  return (
    <div className="mobile-frame volunteer-page volunteer-v04">
      <div className="v04-topbar">
        <button
          type="button"
          className="v04-back-btn"
          aria-label="수거 지역 선택으로 돌아가기"
          onClick={onBackToRegion}
        >
          <BackIcon />
        </button>
      </div>

      <div className="v04-body">
        <header className="v04-header">
          <h1 className="v04-title">촬영한 고민 편지 {count}명</h1>
          <button
            type="button"
            className="v04-region-change-link"
            onClick={onBackToRegion}
          >
            {region} · 수거 지역 바꾸기
          </button>
        </header>

        <button
          type="button"
          className="v04-empty-capture-card"
          disabled={busy}
          onClick={onStartCapture}
        >
          <span className="v04-empty-camera-circle">
            <CameraIcon />
          </span>
          <span className="v04-empty-capture-title">고민 편지 촬영하기</span>
          {!hasLetters && (
            <span className="v04-empty-capture-sub">
              아직 촬영한 편지가 없어요
            </span>
          )}
        </button>

        {onAttachFile && (
          <button
            type="button"
            className="v04-file-attach-link"
            disabled={busy}
            onClick={onAttachFile}
          >
            파일로 첨부하기
          </button>
        )}

        {hasLetters && (
          <VolunteerLetterGrid
            letters={letters}
            showAddTile={false}
            busy={busy}
            onInspectLetter={onInspectLetter}
            onDeleteLetter={onDeleteLetter}
          />
        )}

        <p className="v04-storage-note">
          <LockIcon />
          <span>업로드 전까지 앱 안에만 임시 보관돼요</span>
        </p>
      </div>

      <footer className="v04-footer">
        <button
          type="button"
          className={`v04-upload-btn ${hasLetters ? "active" : ""}`}
          disabled={!hasLetters || busy}
          onClick={onSubmitBatch}
        >
          업로드하기
        </button>
      </footer>
    </div>
  );
}
