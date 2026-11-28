import type { LetterDraft } from "../prototype/model";
import { VolunteerLetterGrid } from "./VolunteerLetterGrid";

interface VolunteerReviewListProps {
  region: string;
  letters: LetterDraft[];
  busy: boolean;
  onBack: () => void;
  onChangeRegion: () => void;
  onAddMore: () => void;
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

/** V-04: Captured letter batch review & submit screen (reached after shooting -> "편지 보내기"). */
export function VolunteerReviewList({
  region,
  letters,
  busy,
  onBack,
  onChangeRegion,
  onAddMore,
  onInspectLetter,
  onDeleteLetter,
  onSubmitBatch,
}: VolunteerReviewListProps) {
  const count = letters.length;
  const hasLetters = count > 0;

  return (
    <div className="mobile-frame volunteer-page volunteer-v04">
      <div className="v04-topbar">
        <button
          type="button"
          className="v04-back-btn"
          aria-label="임시 저장 목록으로 돌아가기"
          onClick={onBack}
        >
          <BackIcon />
        </button>
      </div>

      <div className="v04-body">
        <header className="v04-header">
          <h1 className="v04-title">{count}명의 고민 편지</h1>
          <button
            type="button"
            className="v04-region-change-link"
            onClick={onChangeRegion}
          >
            {region} · 수거 지역 바꾸기
          </button>
        </header>

        <VolunteerLetterGrid
          letters={letters}
          showAddTile={true}
          busy={busy}
          onAddMore={onAddMore}
          onInspectLetter={onInspectLetter}
          onDeleteLetter={onDeleteLetter}
        />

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
          {hasLetters ? `${count}명의 고민 편지 업로드하기` : "업로드하기"}
        </button>
      </footer>
    </div>
  );
}
