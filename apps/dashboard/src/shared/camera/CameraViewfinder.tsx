import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { detectDocumentQuad } from "./documentDetector";
import {
  DEFAULT_GUIDE_RECT,
  evaluateFrameQuality,
  rgbaToGrayscale,
  type FrameQualityResult,
} from "./frameAnalysis";
import {
  computeCoverCropRect,
  smoothQuad,
  type DocumentQuad,
} from "./quadValidation";
import type { CameraQualityConfig, CapturedPhoto } from "./types";
import { useCameraStream } from "./useCameraStream";

const ANALYSIS_INTERVAL_MS = 180;
const SAMPLE_WIDTH = 280;
const AUTO_SHUTTER_STREAK = 3;
const AUTO_SHUTTER_COOLDOWN_MS = 1400;

export interface CapturedFramePayload {
  photo: CapturedPhoto;
  canvas: HTMLCanvasElement;
  preShotMotion: number;
  liveQuad: DocumentQuad | null;
}

export interface CameraViewfinderProps {
  /** Whether the camera stream and analysis loop should be active. */
  active?: boolean;
  /** Header title shown at the top of the viewfinder. */
  title?: string;
  /** Instructional pill text shown above the guide frame. */
  guideTooltip?: string;
  /** Optional banner right below the top bar (e.g. V-02-2 continuation notice). */
  topBanner?: ReactNode;
  /** Optional strip right above the bottom shutter bar (e.g. V-02-2 page slots). */
  bottomStrip?: ReactNode;
  /** Maximum long-edge pixel dimension for captured JPEG output. */
  maxCaptureDimension?: number;
  /** JPEG compression quality (0..1). */
  captureQuality?: number;
  /** Optional prefix for captured file names. */
  fileNamePrefix?: string;
  /** Optional fallback label when camera is unavailable. */
  fallbackLabel?: string;
  /** Photos captured so far in the current session. */
  capturedPhotos: CapturedPhoto[];
  /** Optional total badge count override (defaults to capturedPhotos.length). */
  badgeCount?: number;
  /** Optional server-tunable quality thresholds. */
  qualityConfig?: CameraQualityConfig;
  /** Allow completing even when current item has 0 photos (e.g. previous items saved). */
  canComplete?: boolean;
  onCapture?: (photo: CapturedPhoto) => void;
  onCaptureFrame?: (payload: CapturedFramePayload) => void | Promise<void>;
  onComplete: () => void;
  onClose: () => void;
  onFallbackToFile?: () => void;
}

export function CameraViewfinder({
  active = true,
  title = "문서 촬영",
  guideTooltip = "편지 전체가 잘리지 않게 맞춰 주세요",
  topBanner,
  bottomStrip,
  maxCaptureDimension = 1400,
  captureQuality = 0.82,
  fileNamePrefix = "camera",
  fallbackLabel = "파일로 등록하기",
  capturedPhotos,
  badgeCount,
  qualityConfig,
  canComplete,
  onCapture,
  onCaptureFrame,
  onComplete,
  onClose,
  onFallbackToFile,
}: CameraViewfinderProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const analysisCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevGrayRef = useRef<Uint8Array | null>(null);
  const currGrayRef = useRef<Uint8Array | null>(null);
  const smoothedQuadRef = useRef<DocumentQuad | null>(null);
  const lastMotionRef = useRef(0);
  const inFlightRef = useRef(false);
  const readyStreakRef = useRef(0);
  const notReadyStreakRef = useRef(0);
  const lastAutoCaptureAtRef = useRef(0);

  const [autoMode, setAutoMode] = useState(true);
  const [flash, setFlash] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [detectedQuad, setDetectedQuad] = useState<DocumentQuad | null>(null);
  const [quality, setQuality] = useState<FrameQualityResult>({
    sharpnessScore: 0,
    sharpnessOk: false,
    edgeContrast: 0,
    edgeMatchedSides: 0,
    edgeOk: false,
    placementStatus: "not-found",
    meanBrightness: 0,
    brightnessStatus: "ok",
    motionScore: 0,
    steady: true,
    ready: false,
    message: "편지 전체가 화면 안에 들어오게 맞춰 주세요",
  });
  const [stableReady, setStableReady] = useState(false);

  const stream = useCameraStream(videoRef, active);

  const captureFrame = useCallback(() => {
    const video = videoRef.current;
    const stage = stageRef.current;
    if (!video || video.readyState < 2 || capturing) return;

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return;

    setCapturing(true);
    setFlash(true);
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function"
    ) {
      navigator.vibrate(25);
    }

    const crop = stage
      ? computeCoverCropRect(vw, vh, stage.clientWidth, stage.clientHeight)
      : { sx: 0, sy: 0, sw: vw, sh: vh };

    const scale = Math.min(1, maxCaptureDimension / Math.max(crop.sw, crop.sh));
    const targetW = Math.max(1, Math.round(crop.sw * scale));
    const targetH = Math.max(1, Math.round(crop.sh * scale));

    const captureCanvas = document.createElement("canvas");
    captureCanvas.width = targetW;
    captureCanvas.height = targetH;
    const ctx = captureCanvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(
        video,
        crop.sx,
        crop.sy,
        crop.sw,
        crop.sh,
        0,
        0,
        targetW,
        targetH,
      );
      const src = captureCanvas.toDataURL("image/jpeg", captureQuality);
      const photo: CapturedPhoto = {
        id: crypto.randomUUID(),
        name: `${fileNamePrefix}-${capturedPhotos.length + 1}.jpg`,
        src,
      };
      if (onCaptureFrame) {
        void Promise.resolve(
          onCaptureFrame({
            photo,
            canvas: captureCanvas,
            preShotMotion: lastMotionRef.current,
            liveQuad: smoothedQuadRef.current,
          }),
        );
      } else {
        onCapture?.(photo);
      }
    }

    readyStreakRef.current = 0;
    setTimeout(() => setFlash(false), 160);
    setTimeout(() => setCapturing(false), 260);
  }, [
    captureQuality,
    capturedPhotos.length,
    capturing,
    fileNamePrefix,
    maxCaptureDimension,
    onCapture,
    onCaptureFrame,
  ]);

  useEffect(() => {
    if (!active || stream.status !== "ready") {
      smoothedQuadRef.current = null;
      setDetectedQuad(null);
      return;
    }

    if (!analysisCanvasRef.current) {
      analysisCanvasRef.current = document.createElement("canvas");
    }

    let cancelled = false;

    const tick = async () => {
      if (inFlightRef.current || cancelled) return;
      const video = videoRef.current;
      const stage = stageRef.current;
      const canvas = analysisCanvasRef.current;
      if (!video || !stage || !canvas || video.readyState < 2) return;
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const stageW = stage.clientWidth;
      const stageH = stage.clientHeight;
      if (!vw || !vh || !stageW || !stageH) return;

      inFlightRef.current = true;
      try {
        const crop = computeCoverCropRect(vw, vh, stageW, stageH);
        const sampleH = Math.max(
          120,
          Math.round((SAMPLE_WIDTH * stageH) / stageW),
        );

        if (canvas.width !== SAMPLE_WIDTH || canvas.height !== sampleH) {
          canvas.width = SAMPLE_WIDTH;
          canvas.height = sampleH;
          prevGrayRef.current = null;
          currGrayRef.current = new Uint8Array(SAMPLE_WIDTH * sampleH);
        }

        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;

        ctx.drawImage(
          video,
          crop.sx,
          crop.sy,
          crop.sw,
          crop.sh,
          0,
          0,
          SAMPLE_WIDTH,
          sampleH,
        );

        const imgData = ctx.getImageData(0, 0, SAMPLE_WIDTH, sampleH);
        const curr = rgbaToGrayscale(
          imgData.data,
          currGrayRef.current ?? undefined,
        );
        currGrayRef.current = curr;

        const { quad } = await detectDocumentQuad(canvas);
        if (cancelled) return;

        const nextSmoothed = quad
          ? smoothQuad(smoothedQuadRef.current, quad, 0.35)
          : null;
        smoothedQuadRef.current = nextSmoothed;
        setDetectedQuad(nextSmoothed);

        const result = evaluateFrameQuality(
          curr,
          SAMPLE_WIDTH,
          sampleH,
          prevGrayRef.current,
          DEFAULT_GUIDE_RECT,
          qualityConfig?.live,
          nextSmoothed,
        );

        lastMotionRef.current = result.motionScore;

        if (
          !prevGrayRef.current ||
          prevGrayRef.current.length !== curr.length
        ) {
          prevGrayRef.current = new Uint8Array(curr.length);
        }
        prevGrayRef.current.set(curr);

        setQuality(result);

        if (result.ready) {
          readyStreakRef.current += 1;
          notReadyStreakRef.current = 0;
          if (readyStreakRef.current >= 2) {
            setStableReady(true);
          }
          const now = Date.now();
          if (
            autoMode &&
            !capturing &&
            readyStreakRef.current >= AUTO_SHUTTER_STREAK &&
            now - lastAutoCaptureAtRef.current >= AUTO_SHUTTER_COOLDOWN_MS
          ) {
            lastAutoCaptureAtRef.current = now;
            captureFrame();
          }
        } else {
          readyStreakRef.current = Math.max(0, readyStreakRef.current - 1);
          notReadyStreakRef.current += 1;
          if (notReadyStreakRef.current >= 3) {
            setStableReady(false);
          }
        }
      } finally {
        inFlightRef.current = false;
      }
    };

    const timer = window.setInterval(() => {
      void tick();
    }, ANALYSIS_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [active, autoMode, captureFrame, capturing, qualityConfig, stream.status]);

  const latestPhoto = capturedPhotos[capturedPhotos.length - 1];
  const displayCount = badgeCount ?? capturedPhotos.length;
  const quadPointsAttr = detectedQuad
    ? [
        detectedQuad.topLeft,
        detectedQuad.topRight,
        detectedQuad.bottomRight,
        detectedQuad.bottomLeft,
      ]
        .map((p) => `${(p.x * 100).toFixed(2)},${(p.y * 100).toFixed(2)}`)
        .join(" ")
    : "";

  return (
    <div
      className="camera-viewfinder"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <header className="camera-topbar">
        <button
          type="button"
          className="camera-icon-btn"
          aria-label="촬영 닫기"
          onClick={onClose}
        >
          ✕
        </button>
        <h2 className="camera-title">{title}</h2>
        <button
          type="button"
          className={`camera-auto-toggle ${autoMode ? "active" : ""}`}
          aria-pressed={autoMode}
          onClick={() => setAutoMode((v) => !v)}
        >
          {autoMode ? "자동" : "수동"}
        </button>
      </header>

      {topBanner}

      <div ref={stageRef} className="camera-stage">
        <video
          ref={videoRef}
          className="camera-video"
          autoPlay
          playsInline
          muted
        />

        {stream.status === "ready" && detectedQuad && (
          <svg
            className="camera-quad-overlay"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <polygon
              className={`camera-quad-polygon ${
                stableReady ? "ok" : quality.edgeOk ? "focus" : "adjust"
              }`}
              points={quadPointsAttr}
            />
          </svg>
        )}

        {flash && <div className="camera-flash" aria-hidden="true" />}

        {stream.status === "ready" && (
          <div className="camera-overlay">
            <p className="camera-tooltip">{guideTooltip}</p>

            <div
              className={`camera-guide-frame ${stableReady ? "ready" : ""}`}
              aria-hidden="true"
            >
              <span className="corner tl" />
              <span className="corner tr" />
              <span className="corner bl" />
              <span className="corner br" />
            </div>

            <div
              className={`camera-status-chip ${stableReady ? "ok" : ""}`}
              role="status"
              aria-live="polite"
            >
              {stableReady ? "✓ 편지 인식 · 선명도 OK" : quality.message}
            </div>
          </div>
        )}

        {stream.status === "initializing" && (
          <div className="camera-fallback">
            <p>카메라를 준비하고 있어요…</p>
          </div>
        )}

        {stream.status === "error" && (
          <div className="camera-fallback" role="alert">
            <p className="camera-fallback-title">카메라를 열 수 없어요</p>
            <p className="camera-fallback-desc">{stream.errorMessage}</p>
            <div className="camera-fallback-actions">
              <button type="button" className="button" onClick={stream.retry}>
                다시 시도
              </button>
              {onFallbackToFile && (
                <button
                  type="button"
                  className="button primary"
                  onClick={onFallbackToFile}
                >
                  {fallbackLabel}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {bottomStrip}

      <footer className="camera-bottom-bar">
        <div className="camera-thumb-slot">
          {latestPhoto ? (
            <div className="camera-thumb-wrap">
              <img
                src={latestPhoto.src}
                alt={`방금 촬영한 ${capturedPhotos.length}번째 사진`}
              />
              <span className="camera-thumb-badge">{displayCount}</span>
            </div>
          ) : (
            <div className="camera-thumb-empty" aria-hidden="true" />
          )}
        </div>

        <button
          type="button"
          className="camera-shutter-btn"
          aria-label="사진 촬영"
          disabled={stream.status !== "ready" || capturing}
          onClick={captureFrame}
        >
          <span className="camera-shutter-inner" />
        </button>

        <div className="camera-done-slot">
          <button
            type="button"
            className="camera-done-btn"
            disabled={!(canComplete ?? capturedPhotos.length > 0)}
            onClick={onComplete}
          >
            완료
          </button>
        </div>
      </footer>
    </div>
  );
}
