/** Pure geometry & placement validation for detected document quadrilaterals. */

import type { NormalizedRect } from "./frameAnalysis";

export interface Point2D {
  x: number;
  y: number;
}

export interface DocumentQuad {
  topLeft: Point2D;
  topRight: Point2D;
  bottomRight: Point2D;
  bottomLeft: Point2D;
}

export type QuadPlacementStatus =
  "not-found" | "clipped" | "too-small" | "too-large" | "invalid-shape" | "ok";

export interface QuadPlacementResult {
  status: QuadPlacementStatus;
  areaRatio: number;
  boundingRoi: NormalizedRect;
  message: string;
}

export interface QuadValidationOptions {
  /** Minimum margin from screen edges (0..0.5) so corners are not clipped. */
  minEdgeMargin?: number;
  /** Minimum fraction of viewport area the document must occupy. */
  minAreaRatio?: number;
  /** Maximum fraction of viewport area before risking edge clipping. */
  maxAreaRatio?: number;
  /** Minimum interior corner angle in degrees. */
  minAngleDeg?: number;
  /** Maximum interior corner angle in degrees. */
  maxAngleDeg?: number;
}

const DEFAULT_OPTIONS: Required<QuadValidationOptions> = {
  minEdgeMargin: 0.008,
  minAreaRatio: 0.12,
  maxAreaRatio: 0.96,
  minAngleDeg: 45,
  maxAngleDeg: 135,
};

/** Spacious outer viewfinder quad used while waiting to lock onto a letter (matches Figma V-02). */
export const IDLE_FRAME_QUAD: DocumentQuad = {
  topLeft: { x: 0.125, y: 0.13 },
  topRight: { x: 0.875, y: 0.13 },
  bottomRight: { x: 0.875, y: 0.78 },
  bottomLeft: { x: 0.125, y: 0.78 },
};

export function quadPoints(
  quad: DocumentQuad,
): [Point2D, Point2D, Point2D, Point2D] {
  return [quad.topLeft, quad.topRight, quad.bottomRight, quad.bottomLeft];
}

/** Computes normalized polygon area (0..1) using the Shoelace formula. */
export function computeQuadAreaRatio(quad: DocumentQuad): number {
  const pts = quadPoints(quad);
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % 4];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

/** Returns true if all 4 vertices wind consistently (strictly convex quad). */
export function isConvexQuad(quad: DocumentQuad): boolean {
  const pts = quadPoints(quad);
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % 4];
    const p2 = pts[(i + 2) % 4];
    const cross = (p1.x - p0.x) * (p2.y - p1.y) - (p1.y - p0.y) * (p2.x - p1.x);
    if (Math.abs(cross) < 1e-6) return false;
    const currentSign = cross > 0 ? 1 : -1;
    if (sign === 0) sign = currentSign;
    else if (sign !== currentSign) return false;
  }
  return true;
}

/** Returns true if all 4 interior corner angles fall within [minDeg, maxDeg]. */
export function checkQuadAngles(
  quad: DocumentQuad,
  minDeg = DEFAULT_OPTIONS.minAngleDeg,
  maxDeg = DEFAULT_OPTIONS.maxAngleDeg,
  width = 1,
  height = 1,
): boolean {
  const pts = quadPoints(quad).map((p) => ({
    x: p.x * width,
    y: p.y * height,
  }));
  for (let i = 0; i < 4; i++) {
    const prev = pts[(i + 3) % 4];
    const curr = pts[i];
    const next = pts[(i + 1) % 4];
    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const mag1 = Math.hypot(v1x, v1y);
    const mag2 = Math.hypot(v2x, v2y);
    if (mag1 < 1e-4 || mag2 < 1e-4) return false;
    const cos = Math.max(
      -1,
      Math.min(1, (v1x * v2x + v1y * v2y) / (mag1 * mag2)),
    );
    const deg = (Math.acos(cos) * 180) / Math.PI;
    if (deg < minDeg || deg > maxDeg) return false;
  }
  return true;
}

/** Computes an inset bounding box inside the quad for sharpness/brightness sampling. */
export function computeQuadInnerRoi(quad: DocumentQuad): NormalizedRect {
  const pts = quadPoints(quad);
  const minX = Math.max(0.01, Math.min(...pts.map((p) => p.x)));
  const maxX = Math.min(0.99, Math.max(...pts.map((p) => p.x)));
  const minY = Math.max(0.01, Math.min(...pts.map((p) => p.y)));
  const maxY = Math.min(0.99, Math.max(...pts.map((p) => p.y)));
  const w = Math.max(0.1, maxX - minX);
  const h = Math.max(0.1, maxY - minY);
  const insetX = w * 0.08;
  const insetY = h * 0.08;
  return {
    x: minX + insetX,
    y: minY + insetY,
    width: Math.max(0.08, w - insetX * 2),
    height: Math.max(0.08, h - insetY * 2),
  };
}

/** Evaluates whether a detected document quad is unclipped, well-sized, and rectangular. */
export function evaluateQuadPlacement(
  quad: DocumentQuad | null,
  options: QuadValidationOptions = {},
  width = 1,
  height = 1,
): QuadPlacementResult {
  const fallbackRoi: NormalizedRect = {
    x: 0.15,
    y: 0.18,
    width: 0.7,
    height: 0.64,
  };

  if (!quad) {
    return {
      status: "not-found",
      areaRatio: 0,
      boundingRoi: fallbackRoi,
      message: "편지 전체가 화면 안에 들어오게 맞춰 주세요",
    };
  }

  const cfg = { ...DEFAULT_OPTIONS, ...options };
  const pts = quadPoints(quad);
  const areaRatio = computeQuadAreaRatio(quad);
  const boundingRoi = computeQuadInnerRoi(quad);

  if (
    pts.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y)) ||
    !isConvexQuad(quad) ||
    !checkQuadAngles(quad, cfg.minAngleDeg, cfg.maxAngleDeg, width, height)
  ) {
    return {
      status: "invalid-shape",
      areaRatio,
      boundingRoi,
      message: "편지 네 모서리가 잘 보이게 각도를 맞춰 주세요",
    };
  }

  const isClipped = pts.some(
    (p) =>
      p.x < cfg.minEdgeMargin ||
      p.x > 1 - cfg.minEdgeMargin ||
      p.y < cfg.minEdgeMargin ||
      p.y > 1 - cfg.minEdgeMargin,
  );
  if (isClipped) {
    return {
      status: "clipped",
      areaRatio,
      boundingRoi,
      message: "편지가 잘리지 않게 조금만 뒤로 물러서 주세요",
    };
  }

  if (areaRatio < cfg.minAreaRatio) {
    return {
      status: "too-small",
      areaRatio,
      boundingRoi,
      message: "편지가 더 잘 보이게 가까이 대 주세요",
    };
  }

  if (areaRatio > cfg.maxAreaRatio) {
    return {
      status: "too-large",
      areaRatio,
      boundingRoi,
      message: "편지 전체가 보이게 조금만 멀리 대 주세요",
    };
  }

  return {
    status: "ok",
    areaRatio,
    boundingRoi,
    message: "✓ 편지 인식 OK",
  };
}

/** Smooths quad corners with exponential moving average to prevent overlay jitter. */
export function smoothQuad(
  prev: DocumentQuad | null,
  next: DocumentQuad | null,
  alpha = 0.35,
): DocumentQuad | null {
  if (!next) return null;
  if (!prev) return next;
  const lerp = (a: number, b: number) => a + (b - a) * alpha;
  const blend = (p1: Point2D, p2: Point2D): Point2D => ({
    x: lerp(p1.x, p2.x),
    y: lerp(p1.y, p2.y),
  });
  return {
    topLeft: blend(prev.topLeft, next.topLeft),
    topRight: blend(prev.topRight, next.topRight),
    bottomRight: blend(prev.bottomRight, next.bottomRight),
    bottomLeft: blend(prev.bottomLeft, next.bottomLeft),
  };
}

export interface AdaptiveSmoothOptions {
  /** Normalized displacement below which micro-jitter is ignored. */
  deadband?: number;
  /** Displacement threshold above which fast snapping alpha is used. */
  fastThreshold?: number;
  /** Smoothing factor for steady hand movements. */
  slowAlpha?: number;
  /** Smoothing factor for rapid panning or initial lock-on. */
  fastAlpha?: number;
}

/**
 * Adaptive EMA with spatial deadband: eliminates sub-pixel vibration while held steady
 * yet snaps quickly when the user moves the camera or locks onto a letter.
 */
export function smoothQuadAdaptive(
  prev: DocumentQuad | null,
  next: DocumentQuad | null,
  options: AdaptiveSmoothOptions = {},
): DocumentQuad | null {
  if (!next) return null;
  if (!prev) return next;
  const deadband = options.deadband ?? 0.004;
  const fastThreshold = options.fastThreshold ?? 0.04;
  const slowAlpha = options.slowAlpha ?? 0.26;
  const fastAlpha = options.fastAlpha ?? 0.58;

  const pPrev = quadPoints(prev);
  const pNext = quadPoints(next);
  let maxDelta = 0;
  for (let i = 0; i < 4; i++) {
    const d = Math.hypot(pNext[i].x - pPrev[i].x, pNext[i].y - pPrev[i].y);
    if (d > maxDelta) maxDelta = d;
  }

  if (maxDelta < deadband) return prev;
  const alpha = maxDelta >= fastThreshold ? fastAlpha : slowAlpha;
  return smoothQuad(prev, next, alpha);
}

export interface CornerBracketOptions {
  /** Maximum arm length in CSS pixels. */
  armPx?: number;
  /** Maximum arm length as a fraction of the shortest adjacent side. */
  maxSideRatio?: number;
  /** Outward visual padding in CSS pixels so brackets hug outside paper corners. */
  outsetPx?: number;
}

/**
 * Builds 4 pixel-space SVG path strings (`M ... L ... L ...`) for L-shaped corner brackets
 * aligned along the actual edge directions of a detected (or idle) document quad.
 */
export function buildCornerBracketPaths(
  quad: DocumentQuad,
  stageW: number,
  stageH: number,
  options: CornerBracketOptions = {},
): [string, string, string, string] {
  if (stageW <= 0 || stageH <= 0) return ["", "", "", ""];
  const armPx = options.armPx ?? 30;
  const maxSideRatio = options.maxSideRatio ?? 0.22;
  const outsetPx = options.outsetPx ?? 3;
  const clampX = (v: number) => Math.max(3, Math.min(stageW - 3, v));
  const clampY = (v: number) => Math.max(3, Math.min(stageH - 3, v));

  const px = quadPoints(quad).map((p) => ({
    x: p.x * stageW,
    y: p.y * stageH,
  }));

  const paths = px.map((curr, i) => {
    const prev = px[(i + 3) % 4];
    const next = px[(i + 1) % 4];
    const dPrevX = prev.x - curr.x;
    const dPrevY = prev.y - curr.y;
    const dNextX = next.x - curr.x;
    const dNextY = next.y - curr.y;
    const lenPrev = Math.hypot(dPrevX, dPrevY);
    const lenNext = Math.hypot(dNextX, dNextY);
    if (lenPrev < 1 || lenNext < 1) return "";

    const uPrevX = dPrevX / lenPrev;
    const uPrevY = dPrevY / lenPrev;
    const uNextX = dNextX / lenNext;
    const uNextY = dNextY / lenNext;

    let cornerX = curr.x;
    let cornerY = curr.y;
    if (outsetPx > 0) {
      const outX = -(uPrevX + uNextX);
      const outY = -(uPrevY + uNextY);
      const outLen = Math.hypot(outX, outY);
      if (outLen > 1e-3) {
        cornerX = clampX(curr.x + (outX / outLen) * outsetPx);
        cornerY = clampY(curr.y + (outY / outLen) * outsetPx);
      }
    }

    const arm = Math.max(
      8,
      Math.min(armPx, Math.min(lenPrev, lenNext) * maxSideRatio),
    );
    const p1x = clampX(cornerX + uPrevX * arm);
    const p1y = clampY(cornerY + uPrevY * arm);
    const p2x = clampX(cornerX + uNextX * arm);
    const p2y = clampY(cornerY + uNextY * arm);

    return `M ${p1x.toFixed(1)} ${p1y.toFixed(1)} L ${cornerX.toFixed(1)} ${cornerY.toFixed(1)} L ${p2x.toFixed(1)} ${p2y.toFixed(1)}`;
  });

  return paths as [string, string, string, string];
}

/**
 * Computes source crop rectangle matching CSS `object-fit: cover`
 * so analyzed coordinates align 1:1 with the visible viewport stage.
 */
export function computeCoverCropRect(
  videoW: number,
  videoH: number,
  stageW: number,
  stageH: number,
): { sx: number; sy: number; sw: number; sh: number } {
  if (videoW <= 0 || videoH <= 0 || stageW <= 0 || stageH <= 0) {
    return { sx: 0, sy: 0, sw: videoW, sh: videoH };
  }
  const videoAspect = videoW / videoH;
  const stageAspect = stageW / stageH;

  if (videoAspect > stageAspect) {
    const sw = videoH * stageAspect;
    const sx = (videoW - sw) / 2;
    return { sx, sy: 0, sw, sh: videoH };
  } else {
    const sh = videoW / stageAspect;
    const sy = (videoH - sh) / 2;
    return { sx: 0, sy, sw: videoW, sh };
  }
}
