import { CameraViewfinder } from "./CameraViewfinder";
import type { CapturedPhoto } from "./types";
import { useCameraCaptureFlow } from "./useCameraCaptureFlow";

export interface CameraCaptureFlowProps {
  /** Whether the camera capture flow is currently open. */
  open: boolean;
  /** Title shown in the camera top bar (e.g. "고민 편지 촬영", "답장 촬영"). */
  title?: string;
  /** Noun used in prompts/buttons (e.g. "편지", "답장"). */
  itemLabel?: string;
  /** Instructional tooltip shown inside the camera viewfinder. */
  guideTooltip?: string;
  /** Maximum long-edge dimension for captured JPEG output. */
  maxCaptureDimension?: number;
  /** Maximum number of photos allowed in one capture session. */
  maxPhotos?: number;
  /** Whether to prompt "다음 장이 있나요?" after each shot (default: true). */
  askNextPage?: boolean;
  /** File upload fallback label when camera is unavailable. */
  fallbackLabel?: string;
  /** Called with all captured photos when the user chooses to save. */
  onSave: (photos: CapturedPhoto[]) => void;
  /** Called when the user closes/cancels without saving. */
  onClose: () => void;
  /** Called when the user switches to file upload fallback. */
  onFallbackToFile?: () => void;
}

/**
 * Reusable camera capture flow:
 * Viewfinder capture -> "다음 장이 있나요?" confirmation -> save photos callback.
 * Keeps zero dependency on domain models or APIs.
 */
export function CameraCaptureFlow(props: CameraCaptureFlowProps) {
  if (!props.open) return null;
  return <CameraCaptureSession {...props} />;
}

function CameraCaptureSession({
  title = "문서 촬영",
  itemLabel = "편지",
  guideTooltip = "종이 한 장이 화면에 가득 차게 맞춰 주세요",
  maxCaptureDimension = 1400,
  maxPhotos = 12,
  askNextPage = true,
  fallbackLabel = "파일로 등록하기",
  onSave,
  onClose,
  onFallbackToFile,
}: CameraCaptureFlowProps) {
  const flow = useCameraCaptureFlow({
    askNextPage,
    maxPhotos,
    onSave,
  });

  const effectiveStep = flow.step === "closed" ? "capturing" : flow.step;

  const latestPhoto = flow.photos[flow.photos.length - 1];
  const count = flow.photos.length;

  function handleClose() {
    flow.close();
    onClose();
  }

  function handleFallback() {
    flow.close();
    onFallbackToFile?.();
  }

  return (
    <>
      <CameraViewfinder
        active={effectiveStep === "capturing"}
        title={title}
        guideTooltip={guideTooltip}
        maxCaptureDimension={maxCaptureDimension}
        fallbackLabel={fallbackLabel}
        capturedPhotos={flow.photos}
        onCapture={flow.handleCapture}
        onComplete={flow.complete}
        onClose={handleClose}
        onFallbackToFile={onFallbackToFile ? handleFallback : undefined}
      />

      {effectiveStep === "confirm-next" && latestPhoto && (
        <div
          className="camera-next-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="다음 장 확인"
        >
          <div className="camera-next-sheet">
            <div className="camera-next-preview">
              <img
                src={latestPhoto.src}
                alt={`방금 촬영한 ${count}번째 ${itemLabel} 사진`}
              />
              <span className="camera-next-count">{count}장째 촬영 완료</span>
            </div>

            <h3 className="camera-next-title">다음 장이 있나요?</h3>
            <p className="camera-next-desc">
              {count === 1
                ? `${itemLabel}가 여러 장이면 이어서 촬영할 수 있어요.`
                : `지금까지 ${count}장이 한 ${itemLabel}로 묶여 있어요.`}
            </p>

            <div className="camera-next-actions">
              <button
                type="button"
                className="button primary camera-next-btn"
                onClick={flow.continueNext}
              >
                있어요 · 다음 장 이어 찍기
              </button>
              <button
                type="button"
                className="button camera-next-btn"
                onClick={flow.complete}
              >
                {count === 1
                  ? `없어요 · 이 ${itemLabel} 저장 (1장)`
                  : `없어요 · ${count}장 묶어서 저장`}
              </button>
              <button
                type="button"
                className="camera-retake-link"
                onClick={flow.retakeLast}
              >
                방금 찍은 사진 다시 찍기
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
