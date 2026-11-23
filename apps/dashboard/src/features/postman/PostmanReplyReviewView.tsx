import { useState } from "react";
import type { Letter, Page, Reply } from "../prototype/model";
import { apiMode } from "../prototype/api-mode";
import { Button, Field } from "../../shared/ui/Primitives";

interface PostmanReplyReviewViewProps {
  letter: Letter;
  letterDate: string;
  revisionReply?: Reply;
  pages: Page[];
  busy: boolean;
  failure: boolean;
  onFailureChange: (checked: boolean) => void;
  onBack: () => void;
  onAddByCamera: () => void;
  onRetakePage: (pageId: string, pageNumber: number) => void;
  onAddByFile: () => void;
  onDeletePage: (pageId: string) => void;
  onSubmit: () => void;
}

/** P-07: Full-screen reply confirmation & submit view with V-04-style grid and page lightbox. */
export function PostmanReplyReviewView({
  letterDate,
  revisionReply,
  pages,
  busy,
  failure,
  onFailureChange,
  onBack,
  onAddByCamera,
  onRetakePage,
  onAddByFile,
  onDeletePage,
  onSubmit,
}: PostmanReplyReviewViewProps) {
  const [inspectedPageId, setInspectedPageId] = useState<string | null>(null);

  const inspectedIndex = inspectedPageId
    ? pages.findIndex((p) => p.id === inspectedPageId)
    : -1;
  const inspectedPage = inspectedIndex >= 0 ? pages[inspectedIndex] : undefined;

  return (
    <div className="mobile-frame postman-page postman-p07">
      <div className="volunteer-scroll-body">
        <div className="v04-topbar p07-topbar">
          <button
            type="button"
            className="v04-back-btn"
            aria-label="내 답장함으로 돌아가기"
            onClick={onBack}
          >
            ‹
          </button>
        </div>

        <header className="p07-header">
          <h1 className="p07-title">
            {pages.length > 0
              ? `답장 1통(${pages.length}장 분량)을 보낼까요?`
              : "답장을 촬영해 주세요"}
          </h1>
          <p className="p07-subtitle">{letterDate} 고민 편지에 연결돼요</p>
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
          className="v04-grid p07-grid"
          role="list"
          aria-label="촬영한 답장 사진 목록"
        >
          {pages.map((page, idx) => {
            const isText = page.src.startsWith("data:text/plain");
            return (
              <div className="v04-tile p07-tile" role="listitem" key={page.id}>
                <button
                  type="button"
                  className="v04-tile-preview p07-tile-preview"
                  aria-label={`${idx + 1}장 크게 보기 · 다시 찍기`}
                  onClick={() => setInspectedPageId(page.id)}
                >
                  {isText ? (
                    <span className="v04-tile-text">임시 텍스트</span>
                  ) : (
                    <img
                      src={page.src}
                      alt={`촬영한 답장 ${idx + 1}장 미리보기`}
                    />
                  )}
                </button>
                <button
                  type="button"
                  className="v04-delete-btn p07-delete-btn"
                  aria-label={`${idx + 1}장 삭제`}
                  onClick={() => {
                    if (inspectedPageId === page.id) {
                      setInspectedPageId(null);
                    }
                    onDeletePage(page.id);
                  }}
                >
                  ✕
                </button>
              </div>
            );
          })}

          <button
            type="button"
            className="v04-add-tile p07-add-tile"
            disabled={busy}
            onClick={onAddByCamera}
          >
            <span className="v04-add-plus" aria-hidden="true">
              ＋
            </span>
            <span>더 찍기</span>
          </button>
        </div>

        {!apiMode() && (
          <details className="upload-demo-tools">
            <summary>시연 도구</summary>
            <Field label="실패·재시도 시연">
              <span className="check">
                <input
                  type="checkbox"
                  checked={failure}
                  onChange={(e) => onFailureChange(e.target.checked)}
                />
                다음 전송 1회 실패시키기
              </span>
            </Field>
            <button
              type="button"
              className="volunteer-file-link"
              disabled={busy}
              onClick={onAddByFile}
            >
              파일·샘플 이미지로 추가
            </button>
          </details>
        )}
      </div>

      <div className="volunteer-bottom-action p07-bottom-action">
        <Button
          variant="primary"
          disabled={!pages.length || busy}
          onClick={onSubmit}
        >
          답장 보내기
        </Button>
      </div>

      {/* Page Lightbox: 장 탭 → 크게 보기 · 다시 찍기 */}
      {inspectedPage && (
        <div
          className="camera-preview-screen"
          role="dialog"
          aria-modal="true"
          aria-label={`답장 ${inspectedIndex + 1}장 크게 보기`}
        >
          <header className="camera-topbar">
            <button
              type="button"
              className="camera-icon-btn"
              aria-label="크게 보기 닫기"
              onClick={() => setInspectedPageId(null)}
            >
              ✕
            </button>
            <h2 className="camera-title">
              {inspectedIndex + 1}장 / 총 {pages.length}장
            </h2>
            <span className="camera-topbar-spacer" aria-hidden="true" />
          </header>

          <div className="camera-preview-stage">
            {inspectedPage.src.startsWith("data:text/plain") ? (
              <div className="p07-lightbox-text">임시 텍스트 사본</div>
            ) : (
              <div className="camera-single-card">
                <img
                  src={inspectedPage.src}
                  alt={`답장 ${inspectedIndex + 1}장 크게 보기`}
                />
                <span className="camera-page-pill">{inspectedIndex + 1}장</span>
              </div>
            )}
          </div>

          <div className="camera-bottom-sheet">
            <div className="camera-sheet-actions">
              <button
                type="button"
                className="button primary camera-sheet-btn"
                onClick={() => {
                  const targetId = inspectedPage.id;
                  const targetNumber = inspectedIndex + 1;
                  setInspectedPageId(null);
                  onRetakePage(targetId, targetNumber);
                }}
              >
                다시 찍기
              </button>
              <button
                type="button"
                className="button camera-sheet-btn camera-sheet-secondary"
                onClick={() => {
                  const targetId = inspectedPage.id;
                  setInspectedPageId(null);
                  onDeletePage(targetId);
                }}
              >
                이 장 삭제
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
