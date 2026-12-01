import {
  isConvexQuad,
  quadPoints,
  computeQuadAreaRatio,
  type DocumentQuad,
} from "./quadValidation";

export const FULL_IMAGE_QUAD: DocumentQuad = {
  topLeft: { x: 0, y: 0 },
  topRight: { x: 1, y: 0 },
  bottomRight: { x: 1, y: 1 },
  bottomLeft: { x: 0, y: 1 },
};

/** Hard extraction safety, independent of framing preferences. */
export function isExtractableQuad(
  quad: DocumentQuad | null,
): quad is DocumentQuad {
  return (
    !!quad &&
    quadPoints(quad).every(
      (p) =>
        Number.isFinite(p.x) &&
        Number.isFinite(p.y) &&
        p.x >= 0 &&
        p.x <= 1 &&
        p.y >= 0 &&
        p.y <= 1,
    ) &&
    isConvexQuad(quad) &&
    computeQuadAreaRatio(quad) >= 0.005
  );
}

export function quadDistance(a: DocumentQuad, b: DocumentQuad): number {
  return Math.max(
    ...quadPoints(a).map((p, i) =>
      Math.hypot(p.x - quadPoints(b)[i].x, p.y - quadPoints(b)[i].y),
    ),
  );
}

/** Map visible object-fit:cover coordinates back into the uncropped source frame. */
export function coverQuadToSource(
  quad: DocumentQuad,
  crop: { sx: number; sy: number; sw: number; sh: number },
  width: number,
  height: number,
): DocumentQuad {
  const point = (p: { x: number; y: number }) => ({
    x: (crop.sx + p.x * crop.sw) / width,
    y: (crop.sy + p.y * crop.sh) / height,
  });
  return {
    topLeft: point(quad.topLeft),
    topRight: point(quad.topRight),
    bottomRight: point(quad.bottomRight),
    bottomLeft: point(quad.bottomLeft),
  };
}

/** Keep detection in source aspect ratio, then map its corners onto the cover preview. */
export function sourceQuadToCover(
  quad: DocumentQuad,
  crop: { sx: number; sy: number; sw: number; sh: number },
  width: number,
  height: number,
): DocumentQuad {
  const point = (p: { x: number; y: number }) => ({
    x: (p.x * width - crop.sx) / crop.sw,
    y: (p.y * height - crop.sy) / crop.sh,
  });
  return {
    topLeft: point(quad.topLeft),
    topRight: point(quad.topRight),
    bottomRight: point(quad.bottomRight),
    bottomLeft: point(quad.bottomLeft),
  };
}
