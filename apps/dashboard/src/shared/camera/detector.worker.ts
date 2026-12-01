/// <reference lib="webworker" />
import { Scanner, type CornerPoints } from "scanic";
import { countSupportedEdges } from "./boundaryEvidence";
import { enhanceDocumentContrast } from "./lowContrast";
import { evaluateQuadPlacement, type DocumentQuad } from "./quadValidation";

const scanner = new Scanner();
let mlAvailable = true;
const ml = {
  assetBaseUrl: new URL(
    `${import.meta.env.BASE_URL}assets/camera-ml/`,
    self.location.origin,
  ).href,
  numThreads: 1,
  modelFetchTimeoutMs: 8000,
  minScore: 0.5,
};

function normalized(
  corners: CornerPoints,
  width: number,
  height: number,
): DocumentQuad {
  return Object.fromEntries(
    Object.entries(corners).map(([key, p]) => [
      key,
      { x: p.x / width, y: p.y / height },
    ]),
  ) as unknown as DocumentQuad;
}

self.onmessage = async (
  event: MessageEvent<{ id: number; bitmap: ImageBitmap; still: boolean }>,
) => {
  const { id, bitmap, still } = event.data;
  try {
    if (mlAvailable) {
      try {
        let result = await scanner.scan(bitmap, {
          detector: "ml",
          mode: "detect",
          ml,
        });
        // A single retry amplifies faint paper/table differences for the model.
        // Rank both candidates using ORIGINAL pixels; enhancement is not evidence.
        const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
        const sample = new OffscreenCanvas(
          Math.max(1, Math.round(bitmap.width * scale)),
          Math.max(1, Math.round(bitmap.height * scale)),
        );
        const ctx = sample.getContext("2d", { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, sample.width, sample.height);
          const original = ctx.getImageData(0, 0, sample.width, sample.height);
          const evidence = (
            corners: CornerPoints | undefined | null,
            width: number,
            height: number,
          ) => {
            if (!corners) return 0;
            const quad = normalized(corners, width, height);
            if (
              evaluateQuadPlacement(
                quad,
                undefined,
                sample.width,
                sample.height,
              ).status !== "ok"
            )
              return 0;
            return countSupportedEdges(
              original.data,
              sample.width,
              sample.height,
              quad,
            );
          };
          const baseline = evidence(
            result.success ? result.corners : null,
            bitmap.width,
            bitmap.height,
          );
          if (baseline < 4) {
            try {
              const enhanced = new ImageData(
                enhanceDocumentContrast(original.data),
                sample.width,
                sample.height,
              );
              ctx.putImageData(enhanced, 0, 0);
              const retry = await scanner.scan(sample, {
                detector: "ml",
                mode: "detect",
                ml,
              });
              if (
                retry.success &&
                evidence(retry.corners, sample.width, sample.height) > baseline
              ) {
                result = {
                  ...retry,
                  corners: Object.fromEntries(
                    Object.entries(retry.corners!).map(([key, p]) => [
                      key,
                      {
                        x: (p.x / sample.width) * bitmap.width,
                        y: (p.y / sample.height) * bitmap.height,
                      },
                    ]),
                  ) as unknown as CornerPoints,
                };
              }
            } catch {
              // The unmodified candidate remains usable if the optional retry fails.
            }
          }
        }
        self.postMessage({
          id,
          engine: "ml",
          corners: result.success ? result.corners : null,
          confidence: result.confidence ?? 0,
        });
        return;
      } catch {
        mlAvailable = false;
      }
    }
    const result = await scanner.scan(bitmap, {
      detector: "classical",
      mode: "detect",
      maxProcessingDimension: still ? 960 : 480,
      minDetectionConfidence: still ? 0.45 : 0.42,
    });
    self.postMessage({
      id,
      engine: "classical",
      corners:
        result.success && result.isValid !== false ? result.corners : null,
      confidence: result.confidence ?? 0,
    });
  } catch {
    self.postMessage({
      id,
      engine: "unavailable",
      corners: null,
      confidence: 0,
    });
  } finally {
    bitmap.close();
  }
};
