import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_GUIDE_RECT,
  evaluateFrameQuality,
  rgbaToGrayscale,
  type FrameQualityResult,
} from "./frameAnalysis";
import type { CapturedPhoto } from "./types";
import { useCameraStream } from "./useCameraStream";

const ANALYSIS_INTERVAL_MS = 200;
const SAMPLE_WIDTH = 240;
const AUTO_SHUTTER_STREAK = 4;
const AUTO_SHUTTER_COOLDOWN_MS = 1600;

export interface CameraViewfinderProps {
  /** Whether the camera stream and analysis loop should be active. */
  active?: boolean;
  /** Header title shown at the top of the viewfinder. */
  title?: string;
  /** Instructional pill text shown above the guide frame. */
  guideTooltip?: string;
  /** Maximum long-edge pixel dimension for captured JPEG DataURL. */
  maxCaptureDimension?: number;
  /** JPEG compression quality (0..1). */
  captureQuality?: number;
  /** Optional prefix for captured file names. */
  fileNamePrefix?: string;
  /** Optional fallback label when camera is unavailable. */
  fallbackLabel?: string;
  /** Photos captured so far in the current session. */
  capturedPhotos: CapturedPhoto[];
  onCapture: (photo: CapturedPhoto) => void;
  onComplete: () => void;
  onClose: () => void;
  onFallbackToFile?: () => void;
}

export function CameraViewfinder({
  active = true,
  title = "문서 촬영",
  guideTooltip = "종이 한 장이 화면에 가득 차게 맞춰 주세요",
  maxCaptureDimension = 1400,
  captureQuality = 0.82,
  fileNamePrefix = "camera",
  fallbackLabel = "파일로 등록하기",
  capturedPhotos,
  onCapture,
  onComplete,
  onClose,
  onFallbackToFile,
}: CameraViewfinderProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const analysisCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevGrayRef = useRef<Uint8Array | null>(null);
  const currGrayRef = useRef<Uint8Array | null>(null);
  const readyStreakRef = useRef(0);
  const notReadyStreakRef = useRef(0);
  const lastAutoCaptureAtRef = useRef(0);

  const [autoMode, setAutoMode] = useState(true);
  const [flash, setFlash] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [quality, setQuality] = useState<FrameQualityResult>({
    sharpnessScore: 0,
    sharpnessOk: false,
    edgeContrast: 0,
    edgeMatchedSides: 0,
    edgeOk: false,
    meanBrightness: 0,
    brightnessStatus: "ok",
    motionScore: 0,
    steady: true,
    ready: false,
    message: "종이 네 모서리를 가이드에 맞춰 주세요",
  });
  const [stableReady, setStableReady] = useState(false);

  const stream = useCameraStream(videoRef, active);

  const captureFrame = useCallback(() => {
    const video = videoRef.current;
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

    const scale = Math.min(1, maxCaptureDimension / Math.max(vw, vh));
    const targetW = Math.max(1, Math.round(vw * scale));
    const targetH = Math.max(1, Math.round(vh * scale));

    const captureCanvas = document.createElement("canvas");
    captureCanvas.width = targetW;
    captureCanvas.height = targetH;
    const ctx = captureCanvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(video, 0, 0, targetW, targetH);
      const src = captureCanvas.toDataURL("image/jpeg", captureQuality);
      onCapture({
        id: crypto.randomUUID(),
        name: `${fileNamePrefix}-${capturedPhotos.length + 1}.jpg`,
        src,
      });
    }

    readyStreakRef.current = 0;
    setTimeout(() => setFlash(false), 160);
    setTimeout(() => setCapturing(false), 220);
  }, [
    captureQuality,
    capturedPhotos.length,
    capturing,
    fileNamePrefix,
    maxCaptureDimension,
    onCapture,
  ]);

  useEffect(() => {
    if (!active || stream.status !== "ready") return;

    if (!analysisCanvasRef.current) {
      analysisCanvasRef.current = document.createElement("canvas");
    }

    const timer = window.setInterval(() => {
      const video = videoRef.current;
      const canvas = analysisCanvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (!vw || !vh) return;

      const sampleH = Math.max(120, Math.round((vh * SAMPLE_WIDTH) / vw));
      if (canvas.width !== SAMPLE_WIDTH || canvas.height !== sampleH) {
        canvas.width = SAMPLE_WIDTH;
        canvas.height = sampleH;
        prevGrayRef.current = null;
        currGrayRef.current = new Uint8Array(SAMPLE_WIDTH * sampleH);
      }

      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, SAMPLE_WIDTH, sampleH);
      const imgData = ctx.getImageData(0, 0, SAMPLE_WIDTH, sampleH);
      const curr = rgbaToGrayscale(
        imgData.data,
        currGrayRef.current ?? undefined,
      );
      currGrayRef.current = curr;

      const result = evaluateFrameQuality(
        curr,
        SAMPLE_WIDTH,
        sampleH,
        prevGrayRef.current,
        DEFAULT_GUIDE_RECT,
      );

      if (!prevGrayRef.current || prevGrayRef.current.length !== curr.length) {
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
        readyStreakRef.current = 0;
        notReadyStreakRef.current += 1;
        if (notReadyStreakRef.current >= 3) {
          setStableReady(false);
        }
      }
    }, ANALYSIS_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [active, autoMode, captureFrame, capturing, stream.status]);

  const latestPhoto = capturedPhotos[capturedPhotos.length - 1];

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

      <div className="camera-stage">
        <video
          ref={videoRef}
          className="camera-video"
          autoPlay
          playsInline
          muted
        />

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
              {stableReady ? "✓ 가장자리 인식 · 선명도 OK" : quality.message}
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

      <footer className="camera-bottom-bar">
        <div className="camera-thumb-slot">
          {latestPhoto ? (
            <div className="camera-thumb-wrap">
              <img
                src={latestPhoto.src}
                alt={`방금 촬영한 ${capturedPhotos.length}번째 사진`}
              />
              <span className="camera-thumb-badge">
                {capturedPhotos.length}
              </span>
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
            disabled={capturedPhotos.length === 0}
            onClick={onComplete}
          >
            완료
          </button>
        </div>
      </footer>
    </div>
  );
}
