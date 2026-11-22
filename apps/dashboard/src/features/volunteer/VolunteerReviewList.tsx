import type { LetterDraft } from "../prototype/model";
import { apiMode } from "../prototype/api-mode";
import { Button, Field } from "../../shared/ui/Primitives";
import { formatCollectedShort } from "./format";

interface VolunteerReviewListProps {
  region: string;
  collectedAt: string;
  letters: LetterDraft[];
  busy: boolean;
  simulateFailure: boolean;
  onSimulateFailureChange: (checked: boolean) => void;
  onBack: () => void;
  onAddMore: () => void;
  onAddByFile: () => void;
  onInspectLetter: (letter: LetterDraft) => void;
  onDeleteLetter: (letterId: string) => void;
  onSubmitBatch: () => void;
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

/** V-04: Captured letter batch review & submit screen. */
export function VolunteerReviewList({
  region,
  collectedAt,
  letters,
  busy,
  simulateFailure,
  onSimulateFailureChange,
  onBack,
  onAddMore,
  onAddByFile,
  onInspectLetter,
  onDeleteLetter,
  onSubmitBatch,
}: VolunteerReviewListProps) {
  return (
    <div className="mobile-frame volunteer-page volunteer-v04">
      <div className="volunteer-scroll-body">
        <div className="v04-topbar">
          <button
            type="button"
            className="v04-back-btn"
            aria-label="홈으로 돌아가기"
            onClick={onBack}
          >
            ‹
          </button>
        </div>

        <header className="v04-header">
          <h1 className="v04-title">촬영한 고민 편지 {letters.length}통</h1>
          <p className="v04-subtitle">
            {formatCollectedShort(collectedAt, region)}
          </p>
        </header>

        <div
          className="v04-grid"
          role="list"
          aria-label="촬영한 고민 편지 목록"
        >
          {letters.map((letter, idx) => {
            const isText = letter.pages[0]?.src.startsWith("data:text/plain");
            const pageCount = letter.pages.length;
            return (
              <div className="v04-tile" role="listitem" key={letter.id}>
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
                  {pageCount > 1 && (
                    <span className="v04-pages-badge">{pageCount}장 분량</span>
                  )}
                </button>
                <button
                  type="button"
                  className="v04-delete-btn"
                  aria-label={`${idx + 1}번째 편지 삭제`}
                  onClick={() => onDeleteLetter(letter.id)}
                >
                  ✕
                </button>
              </div>
            );
          })}

          <button
            type="button"
            className="v04-add-tile"
            disabled={busy}
            onClick={onAddMore}
          >
            <span className="v04-add-plus" aria-hidden="true">
              ＋
            </span>
            <span>더 찍기</span>
          </button>
        </div>

        <div className="volunteer-privacy-row">
          <p className="v04-storage-note">
            <LockIcon />
            <span>보내기 전까지 앱 안에만 임시 보관돼요</span>
          </p>
          <button
            type="button"
            className="volunteer-file-link"
            disabled={busy}
            onClick={onAddByFile}
          >
            파일로 등록하기
          </button>
        </div>

        {!apiMode() && (
          <details className="upload-demo-tools">
            <summary>시연 도구</summary>
            <Field label="실패·재시도 시연">
              <span className="check">
                <input
                  type="checkbox"
                  checked={simulateFailure}
                  onChange={(e) => onSimulateFailureChange(e.target.checked)}
                />
                다음 전송 1회 실패시키기
              </span>
            </Field>
          </details>
        )}
      </div>

      <div className="volunteer-bottom-action">
        <Button
          variant="primary"
          disabled={!letters.length || !collectedAt || busy}
          onClick={onSubmitBatch}
        >
          {letters.length}통 한 번에 보내기
        </Button>
      </div>
    </div>
  );
}
