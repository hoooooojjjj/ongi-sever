import { quadPoints, type DocumentQuad } from "./quadValidation";

/** Confidence is P(document), not corner accuracy. Require sustained evidence on original pixels. */
export function countSupportedEdges(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  quad: DocumentQuad,
): number {
  const pts = quadPoints(quad);
  const center = {
    x: pts.reduce((sum, p) => sum + p.x, 0) / 4,
    y: pts.reduce((sum, p) => sum + p.y, 0) / 4,
  };
  const pixel = (x: number, y: number, channel: number) => {
    const cx = Math.round(x * width),
      cy = Math.round(y * height);
    let sum = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++)
        sum +=
          rgba[
            (Math.max(0, Math.min(height - 1, cy + dy)) * width +
              Math.max(0, Math.min(width - 1, cx + dx))) *
              4 +
              channel
          ];
    return sum / 9;
  };
  let supported = 0;
  for (let edge = 0; edge < 4; edge++) {
    const a = pts[edge],
      b = pts[(edge + 1) % 4];
    let matchingSamples = 0;
    for (let i = 2; i <= 8; i++) {
      const t = i / 10,
        p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      const dx = center.x - p.x,
        dy = center.y - p.y,
        len = Math.hypot(dx, dy) || 1;
      const ox = (dx / len) * 0.016,
        oy = (dy / len) * 0.016;
      let contrast = 0;
      for (let c = 0; c < 3; c++)
        contrast += Math.abs(
          pixel(p.x + ox, p.y + oy, c) - pixel(p.x - ox, p.y - oy, c),
        );
      if (contrast / 3 >= 2) matchingSamples++;
    }
    // Faint but sustained differences can be valid; one dark pen/text sample cannot
    // substitute for an entire edge. Patch averages reduce single-pixel noise.
    if (matchingSamples >= 5) supported++;
  }
  return supported;
}
