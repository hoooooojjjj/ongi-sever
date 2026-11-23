import type { Letter, Page, Reply } from "../prototype/model";
import { apiMode } from "../prototype/api-mode";
import { Badge, Button } from "../../shared/ui/Primitives";

interface PostmanReplyReviewViewProps {
  letter: Letter;
  letterDate: string;
  revisionReply?: Reply;
  pages: Page[];
  checked: boolean;
  busy: boolean;
  failure: boolean;
  onCheckedChange: (checked: boolean) => void;
  onFailureChange: (checked: boolean) => void;
  onBack: () => void;
  onViewLetter: () => void;
  onOpenGuide: () => void;
  onAddByCamera: () => void;
  onAddByFile: () => void;
  onDeletePage: (pageId: string) => void;
  onSubmit: () => void;
}

/** P-07: Full-screen reply photo confirmation & submission view. */
export function PostmanReplyReviewView({
  letter,
  letterDate,
  revisionReply,
  pages,
  checked,
  busy,
  failure,
  onCheckedChange,
  onFailureChange,
  onBack,
  onViewLetter,
  onOpenGuide,
  onAddByCamera,
  onAddByFile,
  onDeletePage,
  onSubmit,
}: PostmanReplyReviewViewProps) {
  const isRevision = letter.status === "revision";

  return (
    <div className="mobile-frame postman-page postman-p07">
      <div className="volunteer-scroll-body">
        <div className="p02-topbar p07-topbar">
          <button
            type="button"
            className="p05-back-btn"
            aria-label="내 답장함으로 돌아가기"
            onClick={onBack}
          >
            ‹
          </button>
          <strong className="p02-date">
            {isRevision ? "답장 수정 · 재전송 확인" : "답장 보내기 확인"}
          </strong>
          <span className="p02-topbar-spacer" aria-hidden="true" />
        </div>

        <header className="p07-header">
          <div className="p07-letter-meta">
            <div className="postman-card-meta">
              <strong className="postman-card-date">{letterDate}</strong>
              <Badge>{letter.category}</Badge>
              {isRevision && (
                <span className="postman-status-revision">수정 요청</span>
              )}
            </div>
            <button
              type="button"
              className="postman-text-link"
              onClick={onViewLetter}
            >
              고민 다시 보기
            </button>
          </div>
          <h1 className="v04-title">촬영한 답장 {pages.length}장</h1>
        </header>

        {revisionReply && (
          <div className="postman-revision-box p07-revision-box">
            <p className="postman-revision-title">
              <span className="postman-revision-dot" aria-hidden="true">
                !
              </span>
              <span>
                수정 요청 사유
                {revisionReply.feedbackIssues[0]
                  ? ` · ${revisionReply.feedbackIssues[0]}`
                  : ""}
              </span>
            </p>
            {revisionReply.feedbackIssues.length > 1 && (
              <ul className="postman-revision-list">
                {revisionReply.feedbackIssues.slice(1).map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            )}
            {revisionReply.message.trim() && (
              <p className="postman-revision-message">
                “{revisionReply.message}”
              </p>
            )}
          </div>
        )}

        <div
          className="v04-grid"
          role="list"
          aria-label="촬영한 답장 사진 목록"
        >
          {pages.map((page, idx) => {
            const isText = page.src.startsWith("data:text/plain");
            return (
              <div className="v04-tile" role="listitem" key={page.id}>
                <div className="v04-tile-preview">
                  {isText ? (
                    <span className="v04-tile-text">임시 텍스트</span>
                  ) : (
                    <img
                      src={page.src}
                      alt={`촬영한 답장 ${idx + 1}장 미리보기`}
                    />
                  )}
                  <span className="v04-index-badge">{idx + 1}</span>
                </div>
                <button
                  type="button"
                  className="v04-delete-btn"
                  aria-label={`${idx + 1}장 삭제`}
                  onClick={() => onDeletePage(page.id)}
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
            onClick={onAddByCamera}
          >
            <span className="v04-add-plus" aria-hidden="true">
              ＋
            </span>
            <span>더 찍기</span>
          </button>
        </div>

        <div className="volunteer-privacy-row">
          <p className="v04-storage-note">
            <span aria-hidden="true">🔒</span>
            <span>사본은 기기(앨범)에 저장되지 않아요</span>
          </p>
          <button
            type="button"
            className="volunteer-file-link"
            disabled={busy}
            onClick={onAddByFile}
          >
            파일로 추가
          </button>
        </div>

        <div className="p07-check-card">
          <label className="p07-check-label">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => onCheckedChange(e.target.checked)}
            />
            <span>작성 가이드라인을 확인했어요</span>
          </label>
          <button
            type="button"
            className="postman-text-link"
            onClick={onOpenGuide}
          >
            가이드라인 보기
          </button>
        </div>

        {!apiMode() && (
          <details className="upload-demo-tools">
            <summary>시연 도구</summary>
            <label className="check">
              <input
                type="checkbox"
                checked={failure}
                onChange={(e) => onFailureChange(e.target.checked)}
              />
              다음 제출 1회 실패 시연
            </label>
          </details>
        )}
      </div>

      <div className="volunteer-bottom-action">
        <Button
          variant="primary"
          disabled={!pages.length || !checked || busy}
          onClick={onSubmit}
        >
          {pages.length > 0
            ? `답장 보내기 (${pages.length}장)`
            : "답장을 촬영해 주세요"}
        </Button>
      </div>
    </div>
  );
}
