import { useCallback, useState } from "react";
import {
  CameraViewfinder,
  type CapturedFramePayload,
} from "./CameraViewfinder";
import { detectAndExtractDocument } from "./documentDetector";
import {
  assessCapturedPhoto,
  rgbaToGrayscale,
  type CaptureIssue,
} from "./frameAnalysis";
import type { CapturedPhoto } from "./types";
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
  /** Instructional tooltip shown inside the camera viewfinder. */
  guideTooltip?: string;
  /** Maximum long-edge dimension for captured JPEG output. */
  maxCaptureDimension?: number;
  /** Maximum number of photos allowed in one capture session. */
  maxPhotos?: number;
  /** Whether to prompt "다음 장이 있나요?" after each shot (default: true). */
  askNextPage?: boolean;
  /** Keep flow open after saving an item so user can pick "다른 편지도 찍기" or "편지 보내기". */
  continuousBatch?: boolean;
  /** File upload fallback label when camera is unavailable. */
  fallbackLabel?: string;
  /** Called with all captured photos when the user saves an item. */
  onSave: (photos: CapturedPhoto[]) => void;
  /** Called when the user clicks "편지 보내기" after saving an item (V-04). */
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
];

/**
 * Reusable full camera capture flow:
 * V-02 (viewfinder) -> V-03 (quality check) / V-02-1 (1-page) ->
 * V-02-2 (next page) <-> V-02-3 (multi-page) -> saved toast + 2 actions (V-02 / V-04).
 */
export function CameraCaptureFlow(props: CameraCaptureFlowProps) {
  if (!props.open) return null;
  return <CameraCaptureSession {...props} />;
}

function CameraCaptureSession({
  title = "문서 촬영",
  itemLabel = "편지",
  itemIndex = 1,
  totalSavedCount = 0,
  guideTooltip = "편지 전체가 잘리지 않게 맞춰 주세요",
  maxCaptureDimension = 1400,
  maxPhotos = 12,
  askNextPage = true,
  continuousBatch = false,
  fallbackLabel = "파일로 등록하기",
  onSave,
  onGoToSubmit,
  onClose,
  onFallbackToFile,
}: CameraCaptureFlowProps) {
  const [processingShot, setProcessingShot] = useState(false);

  const flow = useCameraCaptureFlow({
    askNextPage,
    continuousBatch,
    maxPhotos,
    onSave,
  });

  const handleCaptureFrame = useCallback(
    async ({
      photo,
      canvas,
      preShotMotion,
      liveQuad,
    }: CapturedFramePayload) => {
      if (processingShot) return;
      setProcessingShot(true);
      try {
        // 1. Analyze still image quality (blur, dark, shadow, clipped)
        const sampleCanvas = document.createElement("canvas");
        const sampleW = 280;
        const sampleH = Math.max(
          120,
          Math.round((sampleW * canvas.height) / canvas.width),
        );
        sampleCanvas.width = sampleW;
        sampleCanvas.height = sampleH;
        const sctx = sampleCanvas.getContext("2d", {
          willReadFrequently: true,
        });

        const { quad, croppedSrc } = await detectAndExtractDocument(canvas);
        const evalQuad = quad ?? liveQuad;

        if (sctx) {
          sctx.drawImage(canvas, 0, 0, sampleW, sampleH);
          const imgData = sctx.getImageData(0, 0, sampleW, sampleH);
          const gray = rgbaToGrayscale(imgData.data);
          const report = assessCapturedPhoto(
            gray,
            sampleW,
            sampleH,
            evalQuad,
            preShotMotion,
          );

          const finalPhoto: CapturedPhoto = croppedSrc
            ? { ...photo, src: croppedSrc }
            : photo;

          if (!report.passed) {
            flow.rejectPhoto(finalPhoto, report);
            return;
          }
          flow.acceptPhoto(finalPhoto);
          return;
        }

        flow.acceptPhoto(croppedSrc ? { ...photo, src: croppedSrc } : photo);
      } finally {
        setProcessingShot(false);
      }
    },
    [flow, processingShot],
  );

  const count = flow.photos.length;
  const isContinuation = count > 0;
  const currentPageNumber = count + 1;
  const viewfinderTitle = isContinuation
    ? `${itemIndex}번째 ${itemLabel} · ${currentPageNumber}장째`
    : title;

  function handleClose() {
    flow.close();
    onClose();
  }

  function handleFallback() {
    flow.close();
    onFallbackToFile?.();
  }

  function handleGoToSubmit() {
    flow.close();
    if (onGoToSubmit) {
      onGoToSubmit();
    } else {
      onClose();
    }
  }

  return (
    <>
      <CameraViewfinder
        active={flow.step === "capturing" && !processingShot}
        title={viewfinderTitle}
        guideTooltip={guideTooltip}
        maxCaptureDimension={maxCaptureDimension}
        fallbackLabel={fallbackLabel}
        capturedPhotos={flow.photos}
        badgeCount={totalSavedCount + count}
        topBanner={
          isContinuation ? (
            <div className="camera-continue-banner" role="status">
              <span aria-hidden="true">🔗</span>
              <span>같은 {itemLabel}에 이어서 찍는 중이에요</span>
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
                {flow.photos.map((p, idx) => (
                  <div className="camera-strip-item" key={p.id}>
                    <img src={p.src} alt={`${idx + 1}장`} />
                    <span>{idx + 1}장</span>
                  </div>
                ))}
                <div className="camera-strip-slot" aria-hidden="true">
                  <span className="camera-strip-slot-box">📷</span>
                  <span>{currentPageNumber}장</span>
                </div>
              </div>
            </div>
          ) : undefined
        }
        onCaptureFrame={handleCaptureFrame}
        onComplete={flow.complete}
        onClose={handleClose}
        onFallbackToFile={onFallbackToFile ? handleFallback : undefined}
      />

      {/* V-03: Blur / Quality Warning & Retake */}
      {flow.step === "review-issue" && flow.pendingIssue && (
        <div
          className="camera-fullscreen-sheet-wrap"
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

          <div className="camera-bottom-sheet">
            <div className="camera-issue-badge" aria-hidden="true">
              !
            </div>
            <h3 className="camera-sheet-title">
              {flow.pendingIssue.report.title}
            </h3>
            <p className="camera-sheet-desc">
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
                onClick={flow.retakeRejected}
              >
                다시 찍기
              </button>
              <button
                type="button"
                className="camera-sheet-link"
                onClick={flow.acceptRejectedPhoto}
              >
                이 사진 그대로 사용하기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* V-02-1 (1 page) & V-02-3 (multi-page) */}
      {flow.step === "confirm-next" && count > 0 && (
        <div
          className="camera-preview-screen"
          role="dialog"
          aria-modal="true"
          aria-label="다음 장 확인"
        >
          <header className="camera-topbar">
            <button
              type="button"
              className="camera-icon-btn"
              aria-label="촬영 닫기"
              onClick={handleClose}
            >
              ✕
            </button>
            <h2 className="camera-title">
              {itemIndex}번째 {itemLabel} · {count}장 촬영됨
            </h2>
            <span className="camera-topbar-spacer" aria-hidden="true" />
          </header>

          <div className="camera-preview-stage">
            {count === 1 ? (
              <div className="camera-single-card">
                <img
                  src={flow.photos[0].src}
                  alt={`촬영한 ${itemLabel} 1장 미리보기`}
                />
                <span className="camera-page-pill">1장</span>
              </div>
            ) : (
              <div className="camera-multi-grid">
                {flow.photos.map((p, idx) => (
                  <div className="camera-multi-card" key={p.id}>
                    <img
                      src={p.src}
                      alt={`촬영한 ${itemLabel} ${idx + 1}장 미리보기`}
                    />
                    <span className="camera-multi-badge">✓ {idx + 1}장</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="camera-bottom-sheet">
            <h3 className="camera-sheet-title">
              {count === 1
                ? `이 ${itemLabel}에 다음 장이 있나요?`
                : "다음 장이 더 있나요?"}
            </h3>
            <p className="camera-sheet-desc">
              {count === 1
                ? `${itemLabel}가 여러 장이면 이어 찍어서 한 통으로 묶어 저장해요.`
                : `지금까지 찍은 장을 한 ${itemLabel}로 묶어 저장해요.`}
            </p>

            <div className="camera-sheet-actions">
              <button
                type="button"
                className="button primary camera-sheet-btn"
                onClick={flow.complete}
              >
                {count === 1
                  ? `없어요 · ${itemLabel} 1통 저장`
                  : `없어요 · ${itemLabel} 1통 저장 (${count}장 분량)`}
              </button>
              <button
                type="button"
                className="button camera-sheet-btn camera-sheet-secondary"
                onClick={flow.continueNext}
              >
                {count === 1
                  ? "있어요 · 다음 장 이어 찍기"
                  : `있어요 · ${count + 1}장째 이어 찍기`}
              </button>
              <button
                type="button"
                className="camera-sheet-link"
                onClick={flow.retakeLast}
              >
                {count === 1 ? "다시 찍기" : "마지막 장 다시 찍기"}
              </button>
            </div>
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
              {Math.max(1, totalSavedCount)}통을 바로 보낼 수 있어요.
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
                onClick={flow.startAnotherItem}
              >
                다른 {itemLabel}도 찍기
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
