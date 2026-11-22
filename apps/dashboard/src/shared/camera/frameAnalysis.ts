/** Pure TypeScript frame quality analysis for the mobile web viewfinder. */

import {
  evaluateQuadPlacement,
  type DocumentQuad,
  type QuadPlacementStatus,
} from "./quadValidation";

export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type BrightnessStatus = "too-dark" | "overexposed" | "ok";

export interface FrameQualityResult {
  sharpnessScore: number;
  sharpnessOk: boolean;
  edgeContrast: number;
  edgeMatchedSides: number;
  edgeOk: boolean;
  placementStatus: QuadPlacementStatus;
  meanBrightness: number;
  brightnessStatus: BrightnessStatus;
  motionScore: number;
  steady: boolean;
  ready: boolean;
  message: string;
}

export interface FrameAnalysisThresholds {
  /** Minimum Laplacian variance inside guide ROI to consider in-focus. */
  minSharpness?: number;
  /** Minimum average inner-vs-outer band brightness contrast for an edge side. */
  minEdgeContrast?: number;
  /** Minimum fraction of sampled edge points that exhibit a clear step. */
  minEdgeGradientRatio?: number;
  /** How many of the 4 guide sides must show a clear paper boundary. */
  minMatchedSides?: number;
  /** Minimum mean luminance (0..255) inside ROI. */
  minBrightness?: number;
  /** Maximum mean luminance (0..255) inside ROI before overexposure warning. */
  maxBrightness?: number;
  /** Maximum frame-to-frame mean absolute difference to be considered steady. */
  maxMotion?: number;
}

export const DEFAULT_GUIDE_RECT: NormalizedRect = {
  x: 0.12,
  y: 0.14,
  width: 0.76,
  height: 0.72,
};

const DEFAULT_THRESHOLDS: Required<FrameAnalysisThresholds> = {
  minSharpness: 45,
  minEdgeContrast: 16,
  minEdgeGradientRatio: 0.35,
  minMatchedSides: 3,
  minBrightness: 42,
  maxBrightness: 242,
  maxMotion: 9,
};

/** Converts RGBA pixel buffer to Rec.601 grayscale luminance in-place. */
export function rgbaToGrayscale(
  rgba: Uint8ClampedArray | Uint8Array,
  outGray?: Uint8Array,
): Uint8Array {
  const pixelCount = Math.floor(rgba.length / 4);
  const gray =
    outGray && outGray.length >= pixelCount
      ? outGray
      : new Uint8Array(pixelCount);

  for (let i = 0, p = 0; p < pixelCount; i += 4, p++) {
    gray[p] = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8;
  }
  return gray;
}

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function toPixelBounds(
  width: number,
  height: number,
  rect: NormalizedRect,
): { left: number; top: number; right: number; bottom: number } {
  const left = clampInt(rect.x * width, 2, width - 3);
  const top = clampInt(rect.y * height, 2, height - 3);
  const right = clampInt((rect.x + rect.width) * width, left + 2, width - 2);
  const bottom = clampInt((rect.y + rect.height) * height, top + 2, height - 2);
  return { left, top, right, bottom };
}

/**
 * Computes 4-neighbor Laplacian variance and mean luminance inside an inset ROI.
 * Restricting to the inner ROI prevents paper-edge step transitions or textured
 * backgrounds from inflating sharpness when the handwriting itself is blurry.
 */
export function analyzeSharpness(
  gray: Uint8Array,
  width: number,
  height: number,
  guideRect: NormalizedRect = DEFAULT_GUIDE_RECT,
): { variance: number; meanBrightness: number } {
  if (width < 8 || height < 8 || gray.length < width * height) {
    return { variance: 0, meanBrightness: 0 };
  }

  const insetX = guideRect.width * 0.1;
  const insetY = guideRect.height * 0.1;
  const innerRect: NormalizedRect = {
    x: guideRect.x + insetX,
    y: guideRect.y + insetY,
    width: Math.max(0.1, guideRect.width - insetX * 2),
    height: Math.max(0.1, guideRect.height - insetY * 2),
  };
  const { left, top, right, bottom } = toPixelBounds(width, height, innerRect);
  let lapSum = 0;
  let lapSqSum = 0;
  let lumSum = 0;
  let count = 0;

  for (let y = top; y < bottom; y++) {
    const row = y * width;
    for (let x = left; x < right; x++) {
      const idx = row + x;
      const center = gray[idx];
      const lap =
        4 * center -
        (gray[idx - 1] + gray[idx + 1] + gray[idx - width] + gray[idx + width]);
      lapSum += lap;
      lapSqSum += lap * lap;
      lumSum += center;
      count++;
    }
  }

  if (count === 0) return { variance: 0, meanBrightness: 0 };
  const meanLap = lapSum / count;
  const variance = Math.max(0, lapSqSum / count - meanLap * meanLap);
  return {
    variance,
    meanBrightness: lumSum / count,
  };
}

/**
 * Measures paper-vs-background boundary contrast along the 4 edges of the guide box.
 */
export function analyzeDocumentEdges(
  gray: Uint8Array,
  width: number,
  height: number,
  guideRect: NormalizedRect = DEFAULT_GUIDE_RECT,
  thresholds: FrameAnalysisThresholds = {},
): { matchedSides: number; averageContrast: number } {
  if (width < 24 || height < 24 || gray.length < width * height) {
    return { matchedSides: 0, averageContrast: 0 };
  }

  const cfg = { ...DEFAULT_THRESHOLDS, ...thresholds };
  const { left, top, right, bottom } = toPixelBounds(width, height, guideRect);
  const band = Math.max(4, Math.round(Math.min(width, height) * 0.04));

  const sampleSide = (
    axis: "horizontal" | "vertical",
    coord: number,
    start: number,
    end: number,
    inwardSign: 1 | -1,
  ): { contrast: number; edgeRatio: number } => {
    const step = Math.max(1, Math.floor((end - start) / 28));
    let contrastSum = 0;
    let strongCount = 0;
    let samples = 0;

    for (let pos = start; pos < end; pos += step) {
      let innerSum = 0;
      let outerSum = 0;
      let innerCount = 0;
      let outerCount = 0;

      for (let d = 2; d <= band; d++) {
        const inCoord = coord + inwardSign * d;
        const outCoord = coord - inwardSign * d;
        if (axis === "horizontal") {
          if (inCoord >= 0 && inCoord < height) {
            innerSum += gray[inCoord * width + pos];
            innerCount++;
          }
          if (outCoord >= 0 && outCoord < height) {
            outerSum += gray[outCoord * width + pos];
            outerCount++;
          }
        } else {
          if (inCoord >= 0 && inCoord < width) {
            innerSum += gray[pos * width + inCoord];
            innerCount++;
          }
          if (outCoord >= 0 && outCoord < width) {
            outerSum += gray[pos * width + outCoord];
            outerCount++;
          }
        }
      }

      if (innerCount > 0 && outerCount > 0) {
        const diff = Math.abs(innerSum / innerCount - outerSum / outerCount);
        contrastSum += diff;
        if (diff >= cfg.minEdgeContrast) strongCount++;
        samples++;
      }
    }

    if (samples === 0) return { contrast: 0, edgeRatio: 0 };
    return {
      contrast: contrastSum / samples,
      edgeRatio: strongCount / samples,
    };
  };

  const marginX = Math.round((right - left) * 0.12);
  const marginY = Math.round((bottom - top) * 0.12);

  const sides = [
    sampleSide("horizontal", top, left + marginX, right - marginX, 1),
    sampleSide("horizontal", bottom, left + marginX, right - marginX, -1),
    sampleSide("vertical", left, top + marginY, bottom - marginY, 1),
    sampleSide("vertical", right, top + marginY, bottom - marginY, -1),
  ];

  let matchedSides = 0;
  let totalContrast = 0;
  for (const s of sides) {
    totalContrast += s.contrast;
    if (
      s.contrast >= cfg.minEdgeContrast &&
      s.edgeRatio >= cfg.minEdgeGradientRatio
    ) {
      matchedSides++;
    }
  }

  return {
    matchedSides,
    averageContrast: totalContrast / sides.length,
  };
}

/** Computes mean absolute difference (MAD) between two grayscale frames inside ROI. */
export function computeFrameMotion(
  prevGray: Uint8Array | null,
  currGray: Uint8Array,
  width: number,
  height: number,
  guideRect: NormalizedRect = DEFAULT_GUIDE_RECT,
): number {
  if (!prevGray || prevGray.length < width * height) return 0;
  const { left, top, right, bottom } = toPixelBounds(width, height, guideRect);
  let diffSum = 0;
  let count = 0;

  for (let y = top; y < bottom; y += 2) {
    const row = y * width;
    for (let x = left; x < right; x += 2) {
      const idx = row + x;
      diffSum += Math.abs(currGray[idx] - prevGray[idx]);
      count++;
    }
  }
  return count === 0 ? 0 : diffSum / count;
}

/** Evaluates combined sharpness, edge alignment, brightness, and hand steadiness. */
export function evaluateFrameQuality(
  gray: Uint8Array,
  width: number,
  height: number,
  prevGray: Uint8Array | null = null,
  guideRect: NormalizedRect = DEFAULT_GUIDE_RECT,
  thresholds: FrameAnalysisThresholds = {},
  detectedQuad?: DocumentQuad | null,
): FrameQualityResult {
  const cfg = { ...DEFAULT_THRESHOLDS, ...thresholds };

  // When a real document quad detector is active (`detectedQuad !== undefined`),
  // evaluate placement (no clipping, reasonable size) and measure sharpness inside the paper ROI.
  const useQuadDetector = detectedQuad !== undefined;
  const placement = useQuadDetector
    ? evaluateQuadPlacement(detectedQuad)
    : null;
  const activeRoi = placement ? placement.boundingRoi : guideRect;

  const { variance, meanBrightness } = analyzeSharpness(
    gray,
    width,
    height,
    activeRoi,
  );

  let matchedSides = 4;
  let averageContrast = 0;
  let edgeOk = false;
  let placementStatus: QuadPlacementStatus = "ok";

  if (placement) {
    placementStatus = placement.status;
    edgeOk = placement.status === "ok";
    matchedSides = edgeOk ? 4 : 0;
  } else {
    const edges = analyzeDocumentEdges(gray, width, height, guideRect, cfg);
    matchedSides = edges.matchedSides;
    averageContrast = edges.averageContrast;
    edgeOk = matchedSides >= cfg.minMatchedSides;
    placementStatus = edgeOk ? "ok" : "not-found";
  }

  const motionScore = computeFrameMotion(
    prevGray,
    gray,
    width,
    height,
    activeRoi,
  );

  const brightnessStatus: BrightnessStatus =
    meanBrightness < cfg.minBrightness
      ? "too-dark"
      : meanBrightness > cfg.maxBrightness
        ? "overexposed"
        : "ok";

  const sharpnessOk = variance >= cfg.minSharpness;
  const steady = prevGray === null ? true : motionScore <= cfg.maxMotion;
  const ready = brightnessStatus === "ok" && sharpnessOk && edgeOk && steady;

  let message = "✓ 편지 인식 · 선명도 OK";
  if (brightnessStatus === "too-dark") {
    message = "조금 더 밝은 곳에서 촬영해 주세요";
  } else if (brightnessStatus === "overexposed") {
    message = "빛 반사를 피해 각도를 살짝 조정해 주세요";
  } else if (!edgeOk) {
    message = placement
      ? placement.message
      : "종이 네 모서리를 가이드에 맞춰 주세요";
  } else if (!sharpnessOk || !steady) {
    message = "초점을 맞추는 중이에요 · 잠시 멈춰 주세요";
  }

  return {
    sharpnessScore: Math.round(variance * 10) / 10,
    sharpnessOk,
    edgeContrast: Math.round(averageContrast * 10) / 10,
    edgeMatchedSides: matchedSides,
    edgeOk,
    placementStatus,
    meanBrightness: Math.round(meanBrightness * 10) / 10,
    brightnessStatus,
    motionScore: Math.round(motionScore * 10) / 10,
    steady,
    ready,
    message,
  };
}
