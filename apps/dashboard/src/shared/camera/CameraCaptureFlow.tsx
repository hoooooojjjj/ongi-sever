import { useEffect, useRef, useState } from "react";
import {
  CameraViewfinder,
  type CapturedFramePayload,
} from "./CameraViewfinder";
import { releaseDocumentDetector } from "./documentDetector";
import { CameraShotProcessor } from "./CameraShotProcessor";
import type { CaptureIssue } from "./frameAnalysis";
import type { CameraQualityConfig, CapturedPhoto } from "./types";
import { useCameraCaptureFlow } from "./useCameraCaptureFlow";

export interface CameraCaptureFlowProps {
  /** Whether the camera capture flow is currently open. */
  open: boolean;
  /** Title shown when taking the first page (e.g. "고민 편지 촬영", "답장 촬영"). */
  title?: string;
  /** Noun used in prompts/buttons (e.g. "편지", "답장"). */
  itemLabel?: string;
  /** 1-based index of the current item being photographed (e.g. 3 -> "3번째 편지"). */
  itemIndex?: number;
  /** Total items already saved in the current batch (used for badge & V-04 CTA). */
  totalSavedCount?: number;
  /** Optional thumbnail src of the latest already-saved item (shown in bottom-left slot). */
  latestSavedThumbSrc?: string;
  /** Instructional tooltip shown inside the camera viewfinder. */
  guideTooltip?: string;
  /** Maximum long-edge dimension for captured JPEG output. */
  maxCaptureDimension?: number;
  /** Maximum number of photos allowed in one capture session. */
  maxPhotos?: number;
  maxFileBytes?: number;
  /** Whether to prompt "다음 장이 있나요?" after each shot (default: true). */
  askNextPage?: boolean;
  /** Keep flow open after saving an item so user can pick "다른 편지도 찍기" or "편지 보내기". */
  continuousBatch?: boolean;
  /** Already-captured photos for this item when opening in append mode (e.g. P-06-2 "+ 더 찍기"). */
  existingPhotos?: CapturedPhoto[];
  /** 1-based page number when opening in single-page retake mode (replaces that page). */
  retakePageNumber?: number;
  /** Server-tunable quality thresholds (sharpness, brightness, shadow, quad). */
  qualityConfig?: CameraQualityConfig;
  /** File upload fallback label when camera is unavailable. */
  fallbackLabel?: string;
  /** Called with all captured photos when the user saves an item. */
  onSave: (photos: CapturedPhoto[]) => void;
  /** Called when the user clicks "편지 보내기" or "완료" with saved items (V-04). */
  onGoToSubmit?: () => void;
  /** Called when the user closes/cancels without saving. */
  onClose: () => void;
  /** Called when the user switches to file upload fallback. */
  onFallbackToFile?: () => void;
}

const ISSUE_CHIPS: { id: CaptureIssue; label: string }[] = [
  { id: "blur", label: "흔들림" },
  { id: "dark", label: "어두움" },
  { id: "shadow", label: "그림자" },
  { id: "clipped", label: "잘림" },
  { id: "unverified-crop", label: "영역 확인" },
  { id: "overexposed", label: "빛 반사" },
  { id: "uncertain", label: "글씨 확인" },
];

/**
 * Reusable full camera capture flow:
 * V-02 (viewfinder) -> V-03 (quality check, 3x failure help) / V-02-1 (1-page) ->
 * V-02-2 (next page + cancel confirm popup) <-> V-02-3 (multi-page) ->
 * saved toast + 2 actions (V-02 / V-04).
 */
export function CameraCaptureFlow(props: CameraCaptureFlowProps) {
  if (!props.open) return null;
  return <CameraCaptureSession {...props} />;
}

function CameraCaptureSession({
  title = "문서 촬영",
  itemLabel = "편지",
  itemIndex,
  totalSavedCount = 0,
  latestSavedThumbSrc,
  guideTooltip = "사각 프레임에 편지가 들어오게 찍어 주세요",
  maxCaptureDimension = 2048,
  maxPhotos = 10,
  maxFileBytes = 10485760,
  askNextPage = true,
  continuousBatch = false,
  existingPhotos = [],
  retakePageNumber,
  qualityConfig,
  fallbackLabel = "파일로 등록하기",
  onSave,
  onGoToSubmit,
  onClose,
  onFallbackToFile,
}: CameraCaptureFlowProps) {
  const [review, setReview] = useState<CapturedFramePayload | null>(null);
  const shotLock = useRef(false);
  const processingShot = review !== null;
  useEffect(() => () => releaseDocumentDetector(), []);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const isRetakeSingle = retakePageNumber !== undefined;
  const flow = useCameraCaptureFlow({
    askNextPage: isRetakeSingle ? true : askNextPage,
    continuousBatch: isRetakeSingle ? false : continuousBatch,
    maxPhotos: isRetakeSingle
      ? 1
      : Math.max(0, maxPhotos - existingPhotos.length),
    onSave,
  });

  function handleCaptureFrame(frame: CapturedFramePayload) {
    if (
      shotLock.current ||
      review ||
      flow.photos.length + existingPhotos.length >= maxPhotos
    )
      return;
    shotLock.current = true;
    setReview(frame);
  }
  function retakeShot() {
    shotLock.current = false;
    flow.retakeRejected();
  }

  const count = flow.photos.length;
  const allPhotos = isRetakeSingle
    ? flow.photos
    : [...existingPhotos, ...flow.photos];
  const totalPageCount = allPhotos.length;
  const isContinuation = !isRetakeSingle && totalPageCount > 0;
  const currentPageNumber = totalPageCount + 1;
  const isLetterItem = itemLabel === "편지";
  const subjectTitle = isLetterItem ? "이 사연자의 편지" : `이 ${itemLabel}`;
  const itemPrefix =
    itemIndex !== undefined ? `${itemIndex}번째 ${itemLabel}` : itemLabel;
  const viewfinderTitle = isRetakeSingle
    ? `${itemPrefix} · ${retakePageNumber}장 다시 찍기`
    : isContinuation
      ? `${subjectTitle} · ${currentPageNumber}번째 장`
      : title;
  const canAddMorePages = !isRetakeSingle && totalPageCount < maxPhotos;

  function requestClose() {
    if (review) {
      setReview(null);
      shotLock.current = false;
      return;
    }
    if (!isRetakeSingle && count > 0) {
      setCancelConfirmOpen(true);
      return;
    }
    flow.close();
    onClose();
  }

  function discardAndClose() {
    setCancelConfirmOpen(false);
    flow.close();
    onClose();
  }

  function savePartialAndContinue() {
    setCancelConfirmOpen(false);
    flow.complete();
  }

  function handleFallback() {
    setCancelConfirmOpen(false);
    if (flow.photos.length) onSave(flow.photos);
    flow.close();
    onFallbackToFile?.();
  }

  function handleGoToSubmit() {
    setCancelConfirmOpen(false);
    flow.close();
    if (onGoToSubmit) {
      onGoToSubmit();
    } else {
      onClose();
    }
  }

  function handleViewfinderDone() {
    if (count > 0) {
      flow.complete();
    } else if (totalSavedCount > 0) {
      handleGoToSubmit();
    }
  }

  return (
    <>
      <CameraViewfinder
        active={flow.step !== "closed"}
        analyzing={
          flow.step === "capturing" &&
          (isRetakeSingle || totalPageCount < maxPhotos) &&
          !processingShot &&
          !cancelConfirmOpen &&
          !helpOpen
        }
        title={viewfinderTitle}
        backgroundHint={isContinuation ? "" : "편지 전체가 보이게 맞춰 주세요"}
        guideTooltip={isContinuation ? "" : guideTooltip}
        maxCaptureDimension={maxCaptureDimension}
        fallbackLabel={fallbackLabel}
        qualityConfig={qualityConfig}
        capturedPhotos={allPhotos}
        fallbackThumbSrc={latestSavedThumbSrc}
        badgeCount={
          existingPhotos.length > 0 && !isRetakeSingle
            ? totalPageCount
            : totalSavedCount + count
        }
        canComplete={
          count > 0 || (onGoToSubmit !== undefined && totalSavedCount > 0)
        }
        topBanner={
          isContinuation ? (
            <div className="camera-continue-banner" role="status">
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M6.6 9.4a3 3 0 0 0 4.24 0l2-2a3 3 0 0 0-4.24-4.24l-1.15 1.15"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M9.4 6.6a3 3 0 0 0-4.24 0l-2 2a3 3 0 0 0 4.24 4.24l1.14-1.14"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>
                {isLetterItem
                  ? "같은 사연자의 편지에 이어서 찍는 중이에요"
                  : `같은 ${itemLabel}에 이어서 찍는 중이에요`}
              </span>
            </div>
          ) : undefined
        }
        bottomStrip={
          isContinuation ? (
            <div className="camera-page-strip">
              <p className="camera-page-strip-label">
                {currentPageNumber}번째 장 촬영
              </p>
              <div className="camera-page-strip-list">
                {allPhotos.map((p, idx) => (
                  <div className="camera-strip-item" key={p.id}>
                    <img src={p.src} alt={`${idx + 1}번째 장`} />
                    <span>{idx + 1}번째 장</span>
                  </div>
                ))}
                <div className="camera-strip-slot" aria-hidden="true">
                  <span className="camera-strip-slot-box">
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M14.5 12.2a1.3 1.3 0 0 1-1.3 1.3H2.8a1.3 1.3 0 0 1-1.3-1.3V5.4a1.3 1.3 0 0 1 1.3-1.3h2.1L6 2.5h4l1.1 1.6h2.1a1.3 1.3 0 0 1 1.3 1.3v6.8Z"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle
                        cx="8"
                        cy="8.6"
                        r="2.2"
                        stroke="currentColor"
                        strokeWidth="1.4"
                      />
                    </svg>
                  </span>
                  <span>{currentPageNumber}번째 장</span>
                </div>
              </div>
            </div>
          ) : undefined
        }
        onCaptureFrame={handleCaptureFrame}
        onComplete={handleViewfinderDone}
        onClose={requestClose}
        onFallbackToFile={onFallbackToFile ? handleFallback : undefined}
      />

      {/* V-03: Blur / Quality Warning & Retake (Figma #930:173) */}
      {flow.step === "review-issue" && flow.pendingIssue && (
        <div
          className="camera-fullscreen-sheet-wrap camera-issue-screen"
          role="dialog"
          aria-modal="true"
          aria-label="촬영 품질 확인"
        >
          <div className="camera-issue-preview-stage">
            <img
              src={flow.pendingIssue.photo.src}
              alt="품질 확인이 필요한 촬영 사진"
            />
          </div>

          <div className="camera-bottom-sheet camera-issue-sheet">
            <div className="camera-issue-badge" aria-hidden="true">
              <svg
                width="22"
                height="22"
                viewBox="0 0 22 22"
                fill="none"
                aria-hidden="true"
              >
                <circle
                  cx="11"
                  cy="11"
                  r="8.5"
                  stroke="#1A1A1A"
                  strokeWidth="1.9"
                />
                <path
                  d="M11 7.2V11.6"
                  stroke="#1A1A1A"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle cx="11" cy="14.7" r="1.1" fill="#1A1A1A" />
              </svg>
            </div>
            <h3 className="camera-sheet-title camera-issue-title">
              {flow.pendingIssue.report.title}
            </h3>
            <p className="camera-sheet-desc camera-issue-desc">
              {flow.pendingIssue.report.description}
            </p>

            <div className="camera-issue-chips" aria-label="감지된 문제">
              {ISSUE_CHIPS.map((chip) => {
                const active = flow.pendingIssue?.report.issues.includes(
                  chip.id,
                );
                return (
                  <span
                    key={chip.id}
                    className={`camera-issue-chip ${active ? "active" : ""}`}
                  >
                    {chip.label}
                  </span>
                );
              })}
            </div>

            <div className="camera-sheet-actions">
              <button
                type="button"
                className="button primary camera-sheet-btn"
                onClick={retakeShot}
              >
                다시 찍기
              </button>
              <button
                type="button"
                className="camera-sheet-link"
                onClick={flow.acceptRejectedPhoto}
              >
                확인했어요 · 이 사진 사용
              </button>
              <button
                type="button"
                className="camera-sheet-link"
                onClick={requestClose}
              >
                촬영 닫기
              </button>
              {flow.consecutiveFailures >= 3 && (
                <div className="camera-sheet-sublinks">
                  <button
                    type="button"
                    className="camera-sheet-link camera-help-link"
                    onClick={() => setHelpOpen(true)}
                  >
                    촬영 도움말 보기
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* V-02-1 (1 page), V-02-3 (multi-page), and single-page retake confirm */}
      {flow.step === "confirm-next" && count > 0 && (
        <div
          className="camera-preview-screen"
          role="dialog"
          aria-modal="true"
          aria-label={isRetakeSingle ? "다시 찍은 사진 확인" : "다음 장 확인"}
        >
          <header className="camera-topbar">
            <button
              type="button"
              className="camera-icon-btn"
              aria-label="촬영 닫기"
              onClick={requestClose}
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 22 22"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M5.5 5.5L16.5 16.5M16.5 5.5L5.5 16.5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
            <h2 className="camera-title">
              {isRetakeSingle
                ? `${itemPrefix} · ${retakePageNumber}장 다시 찍기`
                : totalPageCount === 1
                  ? `${subjectTitle} · 1번째 장 촬영됨`
                  : `${subjectTitle} · ${totalPageCount}번째 장까지 촬영됨`}
            </h2>
            <span className="camera-topbar-spacer" aria-hidden="true" />
          </header>

          <div className="camera-preview-stage">
            {isRetakeSingle || totalPageCount === 1 ? (
              <div className="camera-single-card">
                <img
                  src={allPhotos[0].src}
                  alt={`촬영한 ${itemLabel} ${isRetakeSingle ? retakePageNumber : 1}번째 장 미리보기`}
                />
                <span className="camera-page-pill">
                  {isRetakeSingle ? `${retakePageNumber}번째 장` : "1번째 장"}
                </span>
              </div>
            ) : (
              <div className="camera-multi-grid">
                {allPhotos.map((p, idx) => (
                  <div className="camera-multi-card" key={p.id}>
                    <img
                      src={p.src}
                      alt={`촬영한 ${itemLabel} ${idx + 1}번째 장 미리보기`}
                    />
                    <span className="camera-multi-badge">
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 12 12"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M2.2 6.2L4.8 8.8L9.8 3.6"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      <span>{idx + 1}번째 장</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="camera-bottom-sheet">
            {isRetakeSingle ? (
              <>
                <h3 className="camera-sheet-title">
                  {retakePageNumber}장 사진을 이 사진으로 바꿀까요?
                </h3>
                <p className="camera-sheet-desc">
                  확인하면 기존 {retakePageNumber}장 사진이 새로 찍은 사진으로
                  교체돼요.
                </p>
                <div className="camera-sheet-actions">
                  <button
                    type="button"
                    className="button primary camera-sheet-btn"
                    onClick={flow.complete}
                  >
                    이 사진으로 바꾸기
                  </button>
                  <button
                    type="button"
                    className="button camera-sheet-btn camera-sheet-secondary"
                    onClick={() => {
                      shotLock.current = false;
                      flow.retakeLast();
                    }}
                  >
                    다시 찍기
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3 className="camera-sheet-title">
                  {totalPageCount === 1
                    ? `${subjectTitle}에 다음 장이 있나요?`
                    : `${subjectTitle}에 다음 장이 더 있나요?`}
                </h3>
                <p className="camera-sheet-desc">
                  {totalPageCount === 1
                    ? isLetterItem
                      ? "편지지가 여러 장이면 이어 찍어서 한 사람의 편지로 묶어 저장해요."
                      : `${itemLabel}이 여러 장이면 이어 찍어서 한 묶음으로 저장해요.`
                    : isLetterItem
                      ? "지금까지 찍은 장을 한 사람의 편지로 묶어 저장해요."
                      : `지금까지 찍은 장을 한 ${itemLabel}으로 묶어 저장해요.`}
                </p>

                <div className="camera-sheet-actions">
                  <button
                    type="button"
                    className="button primary camera-sheet-btn"
                    onClick={flow.complete}
                  >
                    {isLetterItem
                      ? totalPageCount === 1
                        ? "없어요 · 이 사연자의 편지 저장"
                        : `없어요 · 이 사연자의 편지 저장 (${totalPageCount}장)`
                      : totalPageCount === 1
                        ? `없어요 · ${itemLabel} 저장 (1장)`
                        : `없어요 · ${totalPageCount}장 묶어서 저장`}
                  </button>
                  {canAddMorePages && (
                    <button
                      type="button"
                      className="button camera-sheet-btn camera-sheet-secondary"
                      onClick={() => {
                        shotLock.current = false;
                        flow.continueNext();
                      }}
                    >
                      {`있어요 · ${totalPageCount + 1}번째 장 이어 찍기`}
                    </button>
                  )}
                  <button
                    type="button"
                    className="camera-sheet-link"
                    onClick={() => {
                      shotLock.current = false;
                      flow.retakeLast();
                    }}
                  >
                    {totalPageCount === 1 ? "다시 찍기" : "마지막 장 다시 찍기"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Saved Toast + 2 Actions (다른 편지도 찍기 -> V-02 / 편지 보내기 -> V-04) */}
      {flow.step === "saved-next" && (
        <div
          className="camera-saved-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="편지 저장 완료"
        >
          <div className="camera-saved-toast" role="status">
            ✓ {Math.max(1, totalSavedCount)}번째 {itemLabel} 저장 (
            {flow.lastSavedCount}장)
          </div>

          <div className="camera-bottom-sheet camera-saved-sheet">
            <h3 className="camera-sheet-title">
              {Math.max(1, totalSavedCount)}번째 {itemLabel}를 저장했어요
            </h3>
            <p className="camera-sheet-desc">
              더 촬영할 {itemLabel}가 있다면 이어서 찍거나, 지금까지 모은{" "}
              {Math.max(1, totalSavedCount)}통을 확인하고 보낼 수 있어요.
            </p>

            <div className="camera-sheet-actions">
              <button
                type="button"
                className="button primary camera-sheet-btn"
                onClick={handleGoToSubmit}
              >
                {itemLabel} 보내기 ({Math.max(1, totalSavedCount)}통)
              </button>
              <button
                type="button"
                className="button camera-sheet-btn camera-sheet-secondary"
                onClick={() => {
                  shotLock.current = false;
                  flow.startAnotherItem();
                }}
              >
                다른 {itemLabel}도 찍기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* V-02-2 Cancel Confirmation Popup */}
      {cancelConfirmOpen && (
        <div
          className="camera-dialog-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="이어 찍기 취소 확인"
        >
          <div className="camera-dialog-card">
            <h3 className="camera-sheet-title">이어 찍기를 취소할까요?</h3>
            <p className="camera-sheet-desc">
              {existingPhotos.length > 0
                ? `방금 추가로 찍은 ${count}장을 포함해 총 ${totalPageCount}장으로 저장하거나, 추가 촬영을 취소할 수 있어요.`
                : `지금까지 찍은 ${count}장만으로 ${itemLabel} 1통을 저장하거나, 촬영을 취소할 수 있어요.`}
            </p>
            <div className="camera-sheet-actions">
              <button
                type="button"
                className="button primary camera-sheet-btn"
                onClick={savePartialAndContinue}
              >
                {existingPhotos.length > 0
                  ? `추가한 ${count}장 포함해 저장 (총 ${totalPageCount}장)`
                  : `지금까지 찍은 ${count}장 저장`}
              </button>
              <button
                type="button"
                className="button camera-sheet-btn camera-sheet-secondary"
                onClick={() => setCancelConfirmOpen(false)}
              >
                계속 이어 찍기
              </button>
              <button
                type="button"
                className="camera-sheet-link"
                onClick={discardAndClose}
              >
                저장하지 않고 나가기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* V-03 3x Failure Photography Help Sheet */}
      {helpOpen && (
        <div
          className="camera-dialog-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="촬영 도움말"
        >
          <div className="camera-dialog-card">
            <h3 className="camera-sheet-title">선명하게 촬영하는 팁</h3>
            <ul className="camera-help-list">
              <li>밝은 조명 아래에서 편지를 평평하게 펼쳐 주세요.</li>
              <li>
                휴대폰 그림자가 편지를 가리지 않게 각도를 살짝 옮겨 주세요.
              </li>
              <li>
                편지 네 모서리가 화면 안쪽에 모두 보이도록 거리를 맞춰 주세요.
              </li>
              <li>
                자동 촬영이 민감하면 우측 상단에서 수동 모드로 바꿀 수 있어요.
              </li>
            </ul>
            <button
              type="button"
              className="button primary camera-sheet-btn"
              onClick={() => setHelpOpen(false)}
            >
              확인했어요
            </button>
          </div>
        </div>
      )}
      {review && (
        <CameraShotProcessor
          frame={review}
          qualityConfig={qualityConfig}
          maxDimension={maxCaptureDimension}
          maxFileBytes={maxFileBytes}
          onCancel={() => {
            setReview(null);
            shotLock.current = false;
            if (flow.step === "review-issue") flow.retakeRejected();
          }}
          onResult={({ photo, report }) => {
            if (report.passed) flow.acceptPhoto(photo);
            else flow.rejectPhoto(photo, report);
            setReview(null);
            shotLock.current = false;
          }}
        />
      )}
    </>
  );
}
