/** Pure TypeScript frame quality analysis for the mobile web viewfinder. */

import {
  evaluateQuadPlacement,
  type DocumentQuad,
  type QuadPlacementStatus,
  type QuadValidationOptions,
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
  minSharpness: 18,
  minEdgeContrast: 16,
  minEdgeGradientRatio: 0.35,
  minMatchedSides: 3,
  minBrightness: 38,
  maxBrightness: 245,
  maxMotion: 18,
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

const SHARPNESS_GRID = 6;
const SHARPNESS_TOP_PERCENTILE = 0.25;

/**
 * Computes tiled top-percentile 4-neighbor Laplacian variance and mean luminance inside ROI.
 * Dividing into a 6x6 tile grid and averaging the sharpest top 25% blocks prevents blank paper
 * margins on handwritten letters from diluting real ink stroke sharpness, while still rejecting
 * globally blurry or out-of-focus photos.
 */
export function analyzeSharpness(
  gray: Uint8Array,
  width: number,
  height: number,
  guideRect: NormalizedRect = DEFAULT_GUIDE_RECT,
  insetRatio = 0.1,
): { variance: number; meanBrightness: number } {
  if (width < 8 || height < 8 || gray.length < width * height) {
    return { variance: 0, meanBrightness: 0 };
  }

  const insetX = guideRect.width * insetRatio;
  const insetY = guideRect.height * insetRatio;
  const innerRect: NormalizedRect =
    insetRatio > 0
      ? {
          x: guideRect.x + insetX,
          y: guideRect.y + insetY,
          width: Math.max(0.1, guideRect.width - insetX * 2),
          height: Math.max(0.1, guideRect.height - insetY * 2),
        }
      : guideRect;
  const { left, top, right, bottom } = toPixelBounds(width, height, innerRect);
  const roiW = right - left;
  const roiH = bottom - top;
  if (roiW <= 0 || roiH <= 0) return { variance: 0, meanBrightness: 0 };

  let totalLumSum = 0;
  let totalCount = 0;

  // For tiny ROIs where tiling is impractical, fall back to single-region Laplacian variance.
  if (roiW < SHARPNESS_GRID * 3 || roiH < SHARPNESS_GRID * 3) {
    let lapSum = 0;
    let lapSqSum = 0;
    for (let y = top; y < bottom; y++) {
      const row = y * width;
      for (let x = left; x < right; x++) {
        const idx = row + x;
        const center = gray[idx];
        const lap =
          4 * center -
          (gray[idx - 1] +
            gray[idx + 1] +
            gray[idx - width] +
            gray[idx + width]);
        lapSum += lap;
        lapSqSum += lap * lap;
        totalLumSum += center;
        totalCount++;
      }
    }
    if (totalCount === 0) return { variance: 0, meanBrightness: 0 };
    const meanLap = lapSum / totalCount;
    return {
      variance: Math.max(0, lapSqSum / totalCount - meanLap * meanLap),
      meanBrightness: totalLumSum / totalCount,
    };
  }

  const tileVariances: number[] = [];
  for (let ty = 0; ty < SHARPNESS_GRID; ty++) {
    const y0 = top + Math.floor((ty * roiH) / SHARPNESS_GRID);
    const y1 = top + Math.floor(((ty + 1) * roiH) / SHARPNESS_GRID);
    for (let tx = 0; tx < SHARPNESS_GRID; tx++) {
      const x0 = left + Math.floor((tx * roiW) / SHARPNESS_GRID);
      const x1 = left + Math.floor(((tx + 1) * roiW) / SHARPNESS_GRID);
      let lapSum = 0;
      let lapSqSum = 0;
      let tileCount = 0;
      for (let y = y0; y < y1; y++) {
        const row = y * width;
        for (let x = x0; x < x1; x++) {
          const idx = row + x;
          const center = gray[idx];
          const lap =
            4 * center -
            (gray[idx - 1] +
              gray[idx + 1] +
              gray[idx - width] +
              gray[idx + width]);
          lapSum += lap;
          lapSqSum += lap * lap;
          totalLumSum += center;
          tileCount++;
          totalCount++;
        }
      }
      if (tileCount > 0) {
        const meanLap = lapSum / tileCount;
        tileVariances.push(
          Math.max(0, lapSqSum / tileCount - meanLap * meanLap),
        );
      }
    }
  }

  if (totalCount === 0 || tileVariances.length === 0) {
    return { variance: 0, meanBrightness: 0 };
  }

  tileVariances.sort((a, b) => b - a);
  const topCount = Math.min(
    tileVariances.length,
    Math.max(4, Math.ceil(tileVariances.length * SHARPNESS_TOP_PERCENTILE)),
  );
  let topSum = 0;
  for (let i = 0; i < topCount; i++) {
    topSum += tileVariances[i];
  }

  return {
    variance: topSum / topCount,
    meanBrightness: totalLumSum / totalCount,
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
  quadOptions?: QuadValidationOptions,
): FrameQualityResult {
  const cfg = { ...DEFAULT_THRESHOLDS, ...thresholds };

  // When a real document quad detector is active (`detectedQuad !== undefined`),
  // evaluate placement (no clipping, reasonable size) and measure sharpness inside the paper ROI.
  const useQuadDetector = detectedQuad !== undefined;
  const placement = useQuadDetector
    ? evaluateQuadPlacement(detectedQuad, quadOptions, width, height)
    : null;
  const activeRoi = placement ? placement.boundingRoi : guideRect;

  const { variance, meanBrightness } = analyzeSharpness(
    gray,
    width,
    height,
    activeRoi,
    placement ? 0 : 0.1,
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

export type CaptureIssue =
  | "blur"
  | "dark"
  | "shadow"
  | "clipped"
  | "unverified-crop"
  | "overexposed"
  | "uncertain";

export interface CaptureQualityReport {
  passed: boolean;
  issues: CaptureIssue[];
  title: string;
  description: string;
  sharpnessScore: number;
  meanBrightness: number;
  shadowSpread: number;
}

/**
 * Splits ROI into a 3x3 grid and measures max-min cell luminance difference
 * to detect strong uneven shadows cast across the letter paper.
 */
export function computeShadowSpread(
  gray: Uint8Array,
  width: number,
  height: number,
  roi: NormalizedRect = DEFAULT_GUIDE_RECT,
): number {
  if (width < 18 || height < 18 || gray.length < width * height) return 0;
  const { left, top, right, bottom } = toPixelBounds(width, height, roi);
  const cellW = Math.max(2, Math.floor((right - left) / 3));
  const cellH = Math.max(2, Math.floor((bottom - top) / 3));

  let minCell = 255;
  let maxCell = 0;

  for (let gy = 0; gy < 3; gy++) {
    for (let gx = 0; gx < 3; gx++) {
      const x0 = left + gx * cellW;
      const y0 = top + gy * cellH;
      const x1 = gx === 2 ? right : x0 + cellW;
      const y1 = gy === 2 ? bottom : y0 + cellH;
      let sum = 0;
      let count = 0;
      for (let y = y0; y < y1; y += 2) {
        const row = y * width;
        for (let x = x0; x < x1; x += 2) {
          sum += gray[row + x];
          count++;
        }
      }
      if (count > 0) {
        const avg = sum / count;
        if (avg < minCell) minCell = avg;
        if (avg > maxCell) maxCell = avg;
      }
    }
  }

  return Math.max(0, maxCell - minCell);
}

/** Document-only tile coverage. Blank margins do not count as readable text evidence. */
export function analyzeDetailCoverage(
  gray: Uint8Array,
  width: number,
  height: number,
  roi: NormalizedRect,
  minSharpness: number,
) {
  const { left, top, right, bottom } = toPixelBounds(width, height, roi);
  let contentTiles = 0,
    sharpTiles = 0;
  for (let gy = 0; gy < 6; gy++)
    for (let gx = 0; gx < 6; gx++) {
      const x0 = left + Math.floor(((right - left) * gx) / 6);
      const x1 = left + Math.floor(((right - left) * (gx + 1)) / 6);
      const y0 = top + Math.floor(((bottom - top) * gy) / 6);
      const y1 = top + Math.floor(((bottom - top) * (gy + 1)) / 6);
      let low = 255,
        high = 0,
        lapSum = 0,
        lapSq = 0,
        gradient = 0,
        n = 0;
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const k = y * width + x,
            c = gray[k];
          low = Math.min(low, c);
          high = Math.max(high, c);
          const lap =
            4 * c -
            gray[k - 1] -
            gray[k + 1] -
            gray[k - width] -
            gray[k + width];
          const dx = gray[k + 1] - gray[k - 1],
            dy = gray[k + width] - gray[k - width];
          lapSum += lap;
          lapSq += lap * lap;
          gradient += dx * dx + dy * dy;
          n++;
        }
      // Starting engineering heuristics; not an OCR-readability claim. Calibrate on physical letters.
      if (n && high - low >= 12) {
        contentTiles++;
        const variance = Math.max(0, lapSq / n - (lapSum / n) ** 2);
        if (
          variance >= minSharpness &&
          variance / Math.max(1, gradient / n) >= 0.35
        )
          sharpTiles++;
      }
    }
  return {
    contentTiles,
    sharpFraction: contentTiles ? sharpTiles / contentTiles : 0,
  };
}

export interface CaptureQualityThresholds {
  minSharpness?: number;
  maxPreShotMotion?: number;
  minBrightness?: number;
  maxShadowSpread?: number;
}

const DEFAULT_CAPTURE_THRESHOLDS: Required<CaptureQualityThresholds> = {
  minSharpness: 14,
  maxPreShotMotion: 24,
  minBrightness: 38,
  maxShadowSpread: 95,
};

/**
 * Evaluates a still captured photo for V-03 quality gates:
 * blur/motion, darkness, uneven shadow, and clipped corners.
 */
export function assessCapturedPhoto(
  gray: Uint8Array,
  width: number,
  height: number,
  detectedQuad?: DocumentQuad | null,
  preShotMotion = 0,
  thresholds: CaptureQualityThresholds = {},
  quadOptions?: QuadValidationOptions,
): CaptureQualityReport {
  const cfg = { ...DEFAULT_CAPTURE_THRESHOLDS, ...thresholds };
  const placement =
    detectedQuad !== undefined
      ? evaluateQuadPlacement(detectedQuad, quadOptions, width, height)
      : null;
  const roi = placement ? placement.boundingRoi : DEFAULT_GUIDE_RECT;

  const { variance, meanBrightness } = analyzeSharpness(
    gray,
    width,
    height,
    roi,
    placement ? 0 : 0.1,
  );
  const shadowSpread = computeShadowSpread(gray, width, height, roi);
  const detail = analyzeDetailCoverage(
    gray,
    width,
    height,
    roi,
    cfg.minSharpness,
  );

  const issues: CaptureIssue[] = [];
  if (
    variance < cfg.minSharpness ||
    preShotMotion > cfg.maxPreShotMotion ||
    (detail.contentTiles >= 2 && detail.sharpFraction < 0.6)
  ) {
    issues.push("blur");
  }
  if (meanBrightness < cfg.minBrightness) {
    issues.push("dark");
  }
  if (
    shadowSpread > cfg.maxShadowSpread &&
    meanBrightness >= cfg.minBrightness
  ) {
    issues.push("shadow");
  }
  if (detail.contentTiles < 2) issues.push("uncertain");
  if (meanBrightness > 245) issues.push("overexposed");
  if (placement && placement.status !== "ok") {
    issues.push(placement.status === "clipped" ? "clipped" : "unverified-crop");
  }

  let title = "촬영 품질 확인 완료";
  let description = "";

  if (issues.includes("unverified-crop")) {
    title = "편지 영역을 확인해 주세요";
    description =
      "편지 전체를 확인하지 못했어요. 영역을 수정하거나 원본을 확대해 글씨가 잘리지 않았는지 확인해 주세요.";
  } else if (issues.includes("overexposed")) {
    title = "빛 반사로 글씨가 사라지지 않았는지 확인해 주세요";
    description =
      "글씨를 확대해 확인하거나 빛 반사를 피해서 다시 촬영해 주세요.";
  } else if (issues.includes("uncertain")) {
    title = "글씨를 확대해서 확인해 주세요";
    description =
      "글씨가 적거나 옅어 자동 판정이 어려워요. 선명하게 읽히는지 확인한 뒤 사용해 주세요.";
  } else if (issues.includes("blur")) {
    title = "초점이 흐릴 수 있어요";
    description =
      "글씨를 확대해서 확인해 주세요. 흐리다면 잠시 멈추고 다시 찍어 주세요.";
  } else if (issues.includes("clipped")) {
    title = "편지 모서리가 잘렸어요";
    description =
      "편지 전체가 화면 안에 모두 들어오도록 조금 뒤로 물러서 다시 찍어 주세요.";
  } else if (issues.includes("dark")) {
    title = "사진이 너무 어두울 수 있어요";
    description =
      "조금 더 밝은 곳에서 편지 글씨가 선명하게 보이도록 다시 찍어 주세요.";
  } else if (issues.includes("shadow")) {
    title = "편지 위에 그림자가 강하게 졌어요";
    description =
      "손이나 조명 그림자가 편지를 가리지 않도록 각도를 살짝 바꿔 다시 찍어 주세요.";
  }

  return {
    passed: issues.length === 0,
    issues,
    title,
    description,
    sharpnessScore: Math.round(variance * 10) / 10,
    meanBrightness: Math.round(meanBrightness * 10) / 10,
    shadowSpread: Math.round(shadowSpread * 10) / 10,
  };
}
