import { useEffect, useRef, useState } from "react";
import { countSupportedEdges } from "./boundaryEvidence";
import { detectDocumentQuad, extractDocumentCanvas } from "./documentDetector";
import {
  assessCapturedPhoto,
  rgbaToGrayscale,
  type CaptureQualityReport,
} from "./frameAnalysis";
import { FULL_IMAGE_QUAD, quadDistance } from "./geometry";
import { evaluateQuadPlacement, type DocumentQuad } from "./quadValidation";
import type { CapturedFramePayload } from "./CameraViewfinder";
import type { CameraQualityConfig, CapturedPhoto } from "./types";

export interface ShotResult {
  photo: CapturedPhoto;
  quad: DocumentQuad | null;
  report: CaptureQualityReport;
}

// A cold/slow model must not hold a manual shot behind the live inference queue.
const DETECTION_BUDGET_MS = 1200;

export function CameraShotProcessor({
  frame,
  qualityConfig,
  maxDimension = 2048,
  maxFileBytes = 10485760,
  onResult,
  onCancel,
}: {
  frame: CapturedFramePayload;
  qualityConfig?: CameraQualityConfig;
  maxDimension?: number;
  maxFileBytes?: number;
  onResult: (result: ShotResult) => void;
  onCancel: () => void;
}) {
  const resultRef = useRef(onResult);
  resultRef.current = onResult;
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let detectionTimer: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      try {
        const detection = await Promise.race([
          detectDocumentQuad(frame.canvas, true),
          new Promise<null>((resolve) => {
            detectionTimer = setTimeout(
              () => resolve(null),
              DETECTION_BUDGET_MS,
            );
          }),
        ]);
        clearTimeout(detectionTimer);
        if (!active) return;
        let quad = detection?.quad ?? null;
        const sample = document.createElement("canvas");
        const ratio = Math.min(
          1,
          640 / Math.max(frame.canvas.width, frame.canvas.height),
        );
        sample.width = Math.max(1, Math.round(frame.canvas.width * ratio));
        sample.height = Math.max(1, Math.round(frame.canvas.height * ratio));
        const sc = sample.getContext("2d", { willReadFrequently: true });
        if (!sc) throw new Error("CANVAS_UNAVAILABLE");
        sc.drawImage(frame.canvas, 0, 0, sample.width, sample.height);
        if (
          !quad ||
          evaluateQuadPlacement(
            quad,
            qualityConfig?.quad,
            frame.canvas.width,
            frame.canvas.height,
          ).status !== "ok" ||
          (frame.liveQuad && quadDistance(quad, frame.liveQuad) > 0.1) ||
          countSupportedEdges(
            sc.getImageData(0, 0, sample.width, sample.height).data,
            sample.width,
            sample.height,
            quad,
          ) < 4
        )
          quad = null;

        // Never crop guessed borders into the only saved copy. Uncertain detection
        // and extraction failures keep the complete image, with an explicit warning.
        let source = frame.canvas;
        if (quad) {
          try {
            source = await extractDocumentCanvas(frame.canvas, quad);
          } catch {
            quad = null;
          }
        }
        if (!active) return;
        const scale = Math.min(
          1,
          maxDimension / Math.max(source.width, source.height),
        );
        const output = document.createElement("canvas");
        output.width = Math.max(1, Math.round(source.width * scale));
        output.height = Math.max(1, Math.round(source.height * scale));
        const ctx = output.getContext("2d");
        if (!ctx) throw new Error("CANVAS_UNAVAILABLE");
        ctx.drawImage(source, 0, 0, output.width, output.height);
        const sampleRatio = Math.min(
          1,
          640 / Math.max(output.width, output.height),
        );
        sample.width = Math.max(8, Math.round(output.width * sampleRatio));
        sample.height = Math.max(8, Math.round(output.height * sampleRatio));
        sc.drawImage(output, 0, 0, sample.width, sample.height);
        const report = assessCapturedPhoto(
          rgbaToGrayscale(
            sc.getImageData(0, 0, sample.width, sample.height).data,
          ),
          sample.width,
          sample.height,
          FULL_IMAGE_QUAD,
          0,
          qualityConfig?.capture,
          { minEdgeMargin: 0, minAreaRatio: 0, maxAreaRatio: 1 },
        );
        if (!quad) {
          report.issues = [
            ...new Set([...report.issues, "unverified-crop" as const]),
          ];
          report.passed = false;
          report.title = "편지 전체와 글씨를 확인해 주세요";
          report.description =
            "편지 경계를 확실히 찾지 못해 원본 전체를 유지했어요. 편지가 잘리지 않았고 글씨가 선명한지 확인해 주세요.";
        }
        const src = output.toDataURL("image/jpeg", 0.9);
        if (
          Math.ceil(((src.length - src.indexOf(",") - 1) * 3) / 4) >
          maxFileBytes
        )
          throw new Error("FILE_TOO_LARGE");
        if (active)
          resultRef.current({ photo: { ...frame.photo, src }, quad, report });
      } catch (error) {
        if (active)
          setError(
            error instanceof Error && error.message === "FILE_TOO_LARGE"
              ? "사진 용량이 서버의 제한을 넘었어요. 더 작은 사진을 선택하거나 다시 촬영해 주세요."
              : "사진을 처리하지 못했어요. 다시 촬영하거나 다른 파일을 선택해 주세요.",
          );
      }
    })();
    return () => {
      active = false;
      clearTimeout(detectionTimer);
    };
    // A shot is immutable. Parent re-renders must not restart processing.
  }, [frame]);

  return (
    <div
      className="camera-preview-screen camera-processing-screen"
      role="dialog"
      aria-modal="true"
      aria-label="사진 확인 중"
    >
      <header className="camera-topbar">
        <button
          type="button"
          className="camera-icon-btn"
          onClick={onCancel}
          aria-label="사진 확인 취소"
        >
          ✕
        </button>
        <h2 className="camera-title">사진 확인</h2>
      </header>
      <div className="camera-processing-preview">
        <img src={frame.photo.src} alt="촬영 원본" />
      </div>
      <div className="camera-bottom-sheet">
        {error ? (
          <p role="alert" className="notice error">
            {error}
          </p>
        ) : (
          <p role="status">사진을 확인하고 있어요…</p>
        )}
        <button type="button" className="camera-sheet-link" onClick={onCancel}>
          취소
        </button>
      </div>
    </div>
  );
}
