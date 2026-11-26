import { Scanner } from "scanic";
import {
  evaluateQuadPlacement,
  type DocumentQuad,
  type QuadValidationOptions,
} from "./quadValidation";

let scannerPromise: Promise<Scanner> | null = null;

async function getScanner(): Promise<Scanner> {
  if (!scannerPromise) {
    scannerPromise = (async () => {
      const scanner = new Scanner({
        detector: "classical",
        mode: "detect",
        maxProcessingDimension: 320,
        minDetectionConfidence: 0.42,
      });
      await scanner.initialize();
      return scanner;
    })();
  }
  return scannerPromise;
}

export interface DetectedQuadOutcome {
  quad: DocumentQuad | null;
  confidence: number;
}

/**
 * Detects the primary document quadrilateral in a cropped preview canvas
 * using scanic's Rust/WASM Canny + contour detector.
 * Fails closed to `quad: null` so camera UI never blocks on detector errors.
 */
export async function detectDocumentQuad(
  canvas: HTMLCanvasElement,
): Promise<DetectedQuadOutcome> {
  if (canvas.width <= 0 || canvas.height <= 0) {
    return { quad: null, confidence: 0 };
  }

  try {
    const scanner = await getScanner();
    const result = await scanner.scan(canvas, {
      mode: "detect",
      detector: "classical",
      maxProcessingDimension: 320,
      minDetectionConfidence: 0.42,
    });

    if (!result.success || !result.corners || result.isValid === false) {
      return { quad: null, confidence: result.confidence ?? 0 };
    }

    const w = canvas.width;
    const h = canvas.height;
    const { topLeft, topRight, bottomRight, bottomLeft } = result.corners;

    return {
      quad: {
        topLeft: { x: topLeft.x / w, y: topLeft.y / h },
        topRight: { x: topRight.x / w, y: topRight.y / h },
        bottomRight: { x: bottomRight.x / w, y: bottomRight.y / h },
        bottomLeft: { x: bottomLeft.x / w, y: bottomLeft.y / h },
      },
      confidence: result.confidence ?? 0,
    };
  } catch {
    return { quad: null, confidence: 0 };
  }
}

export interface ExtractedDocumentOutcome {
  quad: DocumentQuad | null;
  croppedSrc: string | null;
}

/**
 * Detects the letter quadrilateral on a full-resolution captured canvas and
 * extracts a perspective-corrected crop when geometry is valid and unclipped.
 * Falls back to `croppedSrc: null` when uncertain so the caller keeps the original.
 */
export async function detectAndExtractDocument(
  sourceCanvas: HTMLCanvasElement,
  quality = 0.84,
  quadOptions?: QuadValidationOptions,
): Promise<ExtractedDocumentOutcome> {
  if (sourceCanvas.width <= 0 || sourceCanvas.height <= 0) {
    return { quad: null, croppedSrc: null };
  }

  try {
    const scanner = await getScanner();
    const result = await scanner.scan(sourceCanvas, {
      mode: "detect",
      detector: "classical",
      maxProcessingDimension: 384,
      minDetectionConfidence: 0.45,
    });

    if (!result.success || !result.corners || result.isValid === false) {
      return { quad: null, croppedSrc: null };
    }

    const w = sourceCanvas.width;
    const h = sourceCanvas.height;
    const { topLeft, topRight, bottomRight, bottomLeft } = result.corners;
    const quad: DocumentQuad = {
      topLeft: { x: topLeft.x / w, y: topLeft.y / h },
      topRight: { x: topRight.x / w, y: topRight.y / h },
      bottomRight: { x: bottomRight.x / w, y: bottomRight.y / h },
      bottomLeft: { x: bottomLeft.x / w, y: bottomLeft.y / h },
    };

    const placement = evaluateQuadPlacement(quad, quadOptions);
    if (placement.status !== "ok") {
      return { quad, croppedSrc: null };
    }

    const extracted = await scanner.extract(sourceCanvas, result.corners, {
      output: "canvas",
    });

    if (extracted.success && extracted.output instanceof HTMLCanvasElement) {
      return {
        quad,
        croppedSrc: extracted.output.toDataURL("image/jpeg", quality),
      };
    }
    return { quad, croppedSrc: null };
  } catch {
    return { quad: null, croppedSrc: null };
  }
}
