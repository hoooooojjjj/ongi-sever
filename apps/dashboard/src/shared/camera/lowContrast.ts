/** Detection-only contrast stretch. Saved photos always use original pixels. */
export function enhanceDocumentContrast(
  rgba: Uint8ClampedArray,
): Uint8ClampedArray<ArrayBuffer> {
  const histogram = new Uint32Array(256);
  for (let i = 0; i < rgba.length; i += 4) {
    histogram[Math.round((rgba[i] + rgba[i + 1] + rgba[i + 2]) / 3)]++;
  }
  let count = 0;
  let whitePoint = 255;
  for (let value = 255; value >= 0; value--) {
    count += histogram[value];
    if (count >= (rgba.length / 4) * 0.05) {
      whitePoint = value;
      break;
    }
  }
  const output = new Uint8ClampedArray(rgba);
  // Avoid turning a dark exposure into a fabricated bright document.
  if (whitePoint < 180) return output;
  for (let i = 0; i < output.length; i += 4) {
    for (let c = 0; c < 3; c++)
      output[i + c] = 250 + (rgba[i + c] - whitePoint) * 4;
  }
  return output;
}
