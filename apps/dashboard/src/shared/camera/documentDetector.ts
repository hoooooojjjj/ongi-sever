import type { CornerPoints } from "scanic";
import {
  evaluateQuadPlacement,
  type DocumentQuad,
  type QuadValidationOptions,
} from "./quadValidation";
import { isExtractableQuad } from "./geometry";

export interface DetectedQuadOutcome {
  quad: DocumentQuad | null;
  confidence: number;
  engine: "ml" | "classical" | "unavailable";
}
let worker: Worker | null = null;
let serial = 0;
let queue = Promise.resolve();
let cancelPending: (() => void) | undefined;
let generation = 0;

export function releaseDocumentDetector() {
  generation += 1;
  cancelPending?.();
  cancelPending = undefined;
  worker?.terminate();
  worker = null;
}

export async function detectDocumentQuad(
  canvas: HTMLCanvasElement,
  still = false,
): Promise<DetectedQuadOutcome> {
  const none: DetectedQuadOutcome = {
    quad: null,
    confidence: 0,
    engine: "unavailable",
  };
  if (
    !canvas.width ||
    !canvas.height ||
    typeof Worker === "undefined" ||
    typeof createImageBitmap === "undefined"
  )
    return none;
  const requestedGeneration = generation;
  const task = queue
    .then(async () => {
      if (requestedGeneration !== generation) return none;
      const bitmap = await createImageBitmap(canvas);
      if (requestedGeneration !== generation) {
        bitmap.close();
        return none;
      }
      return new Promise<DetectedQuadOutcome>((resolve) => {
        let timer: ReturnType<typeof setTimeout>;
        const finish = (result: DetectedQuadOutcome) => {
          clearTimeout(timer);
          cancelPending = undefined;
          resolve(result);
        };
        try {
          worker ??= new Worker(
            new URL("./detector.worker.ts", import.meta.url),
            { type: "module" },
          );
          const current = worker;
          const id = ++serial;
          cancelPending = () => finish(none);
          timer = setTimeout(() => {
            releaseDocumentDetector();
            finish(none);
          }, 10000);
          current.onerror = () => {
            releaseDocumentDetector();
            finish(none);
          };
          current.onmessage = (
            event: MessageEvent<{
              id: number;
              engine: DetectedQuadOutcome["engine"];
              corners: CornerPoints | null;
              confidence: number;
            }>,
          ) => {
            if (event.data.id !== id) return;
            const { corners, confidence, engine } = event.data;
            const quad = corners
              ? (Object.fromEntries(
                  Object.entries(corners).map(([key, p]) => [
                    key,
                    { x: p.x / canvas.width, y: p.y / canvas.height },
                  ]),
                ) as unknown as DocumentQuad)
              : null;
            finish({
              quad: isExtractableQuad(quad) ? quad : null,
              confidence,
              engine,
            });
          };
          current.postMessage({ id, bitmap, still }, [bitmap]);
        } catch {
          bitmap.close();
          releaseDocumentDetector();
          finish(none);
        }
      });
    })
    .catch(() => none);
  queue = task.then(() => {});
  return task;
}

/** Failure is never silently converted into a successful original. */
export async function extractDocumentCanvas(
  source: HTMLCanvasElement,
  quad: DocumentQuad,
): Promise<HTMLCanvasElement> {
  if (!isExtractableQuad(quad)) throw new Error("INVALID_CROP");
  const { extractDocument } = await import("scanic");
  const corners = Object.fromEntries(
    Object.entries(quad).map(([key, p]) => [
      key,
      { x: p.x * source.width, y: p.y * source.height },
    ]),
  ) as unknown as CornerPoints;
  const result = await extractDocument(source, corners, {
    output: "imagedata",
  });
  if (!result.success || !(result.output instanceof ImageData))
    throw new Error("CROP_FAILED");
  const canvas = document.createElement("canvas");
  canvas.width = result.output.width;
  canvas.height = result.output.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("CANVAS_UNAVAILABLE");
  ctx.putImageData(result.output, 0, 0);
  return canvas;
}

export async function detectAndExtractDocument(
  source: HTMLCanvasElement,
  quality = 0.9,
  quadOptions?: QuadValidationOptions,
) {
  const result = await detectDocumentQuad(source, true);
  if (
    !result.quad ||
    evaluateQuadPlacement(result.quad, quadOptions, source.width, source.height)
      .status !== "ok"
  )
    return { ...result, croppedSrc: null };
  try {
    const canvas = await extractDocumentCanvas(source, result.quad);
    return { ...result, croppedSrc: canvas.toDataURL("image/jpeg", quality) };
  } catch {
    return { ...result, croppedSrc: null };
  }
}
