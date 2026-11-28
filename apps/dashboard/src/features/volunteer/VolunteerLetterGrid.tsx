import type { LetterDraft } from "../prototype/model";

interface VolunteerLetterGridProps {
  letters: LetterDraft[];
  showAddTile: boolean;
  busy?: boolean;
  onAddMore?: () => void;
  onInspectLetter: (letter: LetterDraft) => void;
  onDeleteLetter: (letterId: string) => void;
}

function CloseXIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3 3L9 9M9 3L3 9"
        stroke="#1A1A1A"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 22 22"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M11 4.5V17.5M4.5 11H17.5"
        stroke="#6E6A60"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Shared 3-column captured letter thumbnail grid (Figma 930:194).
 * Used in V-01-3 (`showAddTile={false}`) and V-04 (`showAddTile={true}`).
 */
export function VolunteerLetterGrid({
  letters,
  showAddTile,
  busy = false,
  onAddMore,
  onInspectLetter,
  onDeleteLetter,
}: VolunteerLetterGridProps) {
  return (
    <div className="v04-grid" role="list" aria-label="촬영한 고민 편지 목록">
      {letters.map((letter, idx) => {
        const isText = letter.pages[0]?.src.startsWith("data:text/plain");
        const pageCount = letter.pages.length;
        const isStacked = pageCount > 1;
        return (
          <div
            className={`v04-tile ${isStacked ? "stacked" : ""}`}
            role="listitem"
            key={letter.id}
          >
            {isStacked && (
              <div className="v04-tile-stack-back" aria-hidden="true">
                {!isText && letter.pages[1]?.src && (
                  <img src={letter.pages[1].src} alt="" />
                )}
              </div>
            )}
            <button
              type="button"
              className="v04-tile-preview"
              aria-label={`${idx + 1}번째 편지 ${pageCount}장 확인`}
              onClick={() => onInspectLetter(letter)}
            >
              {isText ? (
                <span className="v04-tile-text">임시 텍스트</span>
              ) : (
                <img
                  src={letter.pages[0]?.src}
                  alt={`${idx + 1}번째 편지 미리보기`}
                />
              )}
              <span className="v04-index-badge">{idx + 1}</span>
              {isStacked && (
                <span className="v04-pages-badge">{pageCount}장</span>
              )}
            </button>
            <button
              type="button"
              className="v04-delete-btn"
              aria-label={`${idx + 1}번째 편지 삭제`}
              onClick={() => onDeleteLetter(letter.id)}
            >
              <CloseXIcon />
            </button>
          </div>
        );
      })}

      {showAddTile && onAddMore && (
        <button
          type="button"
          className="v04-add-tile"
          disabled={busy}
          onClick={onAddMore}
        >
          <PlusIcon />
          <span>더 찍기</span>
        </button>
      )}
    </div>
  );
}
