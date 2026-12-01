import assert from "node:assert/strict";
import test from "node:test";
import {
  captureFlowReducer,
  initialCaptureState,
} from "../src/shared/camera/useCameraCaptureFlow";
import {
  coverQuadToSource,
  FULL_IMAGE_QUAD,
  isExtractableQuad,
  sourceQuadToCover,
} from "../src/shared/camera/geometry";
import { assessCapturedPhoto } from "../src/shared/camera/frameAnalysis";
import { checkQuadAngles } from "../src/shared/camera/quadValidation";
import { createId } from "../src/shared/id";
import { enhanceDocumentContrast } from "../src/shared/camera/lowContrast";
const photo = (id: string) => ({
  id,
  name: `${id}.jpg`,
  src: "data:image/jpeg;base64,synthetic",
});

test("capture state keeps append output separate, enforces zero/full limits and replaces only the last new page", () => {
  assert.equal(
    captureFlowReducer(initialCaptureState, {
      type: "accept",
      photo: photo("blocked"),
      limit: 0,
      ask: true,
    }),
    initialCaptureState,
  );
  let state = captureFlowReducer(initialCaptureState, {
    type: "accept",
    photo: photo("one"),
    limit: 2,
    ask: true,
  });
  state = captureFlowReducer(state, { type: "continue", limit: 2 });
  state = captureFlowReducer(state, {
    type: "accept",
    photo: photo("two"),
    limit: 2,
    ask: true,
  });
  assert.equal(
    captureFlowReducer(state, {
      type: "accept",
      photo: photo("three"),
      limit: 2,
      ask: true,
    }),
    state,
  );
  state = captureFlowReducer(state, {
    type: "accept",
    photo: photo("edited"),
    limit: 2,
    ask: true,
    replace: true,
  });
  assert.deepEqual(
    state.photos.map((p) => p.id),
    ["one", "edited"],
  );
  assert.equal(
    captureFlowReducer(state, { type: "complete", continuous: false }).step,
    "closed",
  );
  assert.equal(
    captureFlowReducer(state, { type: "complete", continuous: true }).step,
    "saved-next",
  );
});

test("editing an accepted photo into a warning removes it from savable pages until explicit confirmation", () => {
  let state = captureFlowReducer(initialCaptureState, {
    type: "accept",
    photo: photo("one"),
    limit: 1,
    ask: true,
  });
  const report = assessCapturedPhoto(
    new Uint8Array(100 * 100).fill(20),
    100,
    100,
    null,
  );
  state = captureFlowReducer(state, {
    type: "reject",
    photo: photo("edited"),
    report,
    replace: true,
  });
  assert.equal(state.photos.length, 0);
  assert.equal(state.step, "review-issue");
  assert.equal(
    captureFlowReducer(state, { type: "complete", continuous: false }),
    state,
  );
  state = captureFlowReducer(state, {
    type: "accept",
    photo: state.pendingIssue!.photo,
    limit: 1,
    ask: true,
  });
  assert.equal(state.step, "confirm-next");
});

test("visible cover quad maps into uncropped source without losing off-screen margins", () => {
  const quad = coverQuadToSource(
    FULL_IMAGE_QUAD,
    { sx: 656.25, sy: 0, sw: 607.5, sh: 1080 },
    1920,
    1080,
  );
  assert.equal(quad.topLeft.x, 656.25 / 1920);
  assert.equal(quad.bottomRight.y, 1);
  assert.ok(quad.bottomRight.x < 1);
  assert.equal(isExtractableQuad(quad), true);
  assert.deepEqual(
    sourceQuadToCover(
      quad,
      { sx: 656.25, sy: 0, sw: 607.5, sh: 1080 },
      1920,
      1080,
    ),
    FULL_IMAGE_QUAD,
  );
});

test("contrast retry amplifies faint bright boundaries without changing originals or inventing invisible edges", async () => {
  const { countSupportedEdges } =
    await import("../src/shared/camera/boundaryEvidence");
  const w = 200,
    h = 300;
  const original = new Uint8ClampedArray(w * h * 4).fill(255);
  const q = {
    topLeft: { x: 0.1, y: 0.1 },
    topRight: { x: 0.9, y: 0.1 },
    bottomRight: { x: 0.9, y: 0.9 },
    bottomLeft: { x: 0.1, y: 0.9 },
  };
  assert.equal(
    countSupportedEdges(enhanceDocumentContrast(original), w, h, q),
    0,
  );
  for (let y = 30; y < 270; y++)
    for (let x = 20; x < 180; x++) {
      const i = (y * w + x) * 4;
      original[i] = original[i + 1] = original[i + 2] = 250;
    }
  const enhanced = enhanceDocumentContrast(original);
  assert.equal(original[(100 * w + 100) * 4], 250);
  assert.equal(enhanced[(100 * w + 100) * 4], 230);
  assert.equal(countSupportedEdges(enhanced, w, h, q), 4);
  assert.equal(enhanced[3], 255);
});

test("manual crop accepts perspective but rejects non-finite, crossed and degenerate corners", () => {
  assert.equal(isExtractableQuad(FULL_IMAGE_QUAD), true);
  assert.equal(
    isExtractableQuad({ ...FULL_IMAGE_QUAD, topLeft: { x: NaN, y: 0 } }),
    false,
  );
  assert.equal(
    isExtractableQuad({
      ...FULL_IMAGE_QUAD,
      topLeft: FULL_IMAGE_QUAD.bottomRight,
    }),
    false,
  );
});

test("angle validation uses actual image dimensions", () => {
  const pixelSquare = {
    topLeft: { x: 0.5, y: 0.1 },
    topRight: { x: 0.9, y: 0.3 },
    bottomRight: { x: 0.5, y: 0.5 },
    bottomLeft: { x: 0.1, y: 0.3 },
  };
  assert.equal(checkQuadAngles(pixelSquare, 85, 95, 400, 800), true);
  assert.equal(checkQuadAngles(pixelSquare, 85, 95), false);
});

test("unverified geometry never silently passes a sharp image", () => {
  const w = 240,
    h = 320,
    gray = new Uint8Array(w * h).fill(200);
  for (let y = 20; y < h - 20; y += 5)
    for (let x = 20; x < w - 20; x += 3) gray[y * w + x] = 40;
  const result = assessCapturedPhoto(gray, w, h, null);
  assert.equal(result.passed, false);
  assert.ok(result.issues.includes("unverified-crop"));
});

test("a few sharp distractor tiles cannot hide a mostly blurred document", () => {
  const w = 320,
    h = 480,
    gray = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      gray[y * w + x] =
        180 + Math.round(25 * Math.sin(x / 12) * Math.cos(y / 12));
  for (let y = 70; y < 100; y += 3)
    for (let x = 70; x < 120; x += 3) gray[y * w + x] = 20;
  const result = assessCapturedPhoto(
    gray,
    w,
    h,
    FULL_IMAGE_QUAD,
    0,
    undefined,
    { minEdgeMargin: 0, maxAreaRatio: 1 },
  );
  assert.equal(result.passed, false);
  assert.ok(result.issues.includes("blur"));
});

test("UUID generation works without the secure-context-only randomUUID method", () => {
  const original = Object.getOwnPropertyDescriptor(crypto, "randomUUID");
  Object.defineProperty(crypto, "randomUUID", {
    value: undefined,
    configurable: true,
  });
  try {
    assert.match(
      createId(),
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  } finally {
    if (original) Object.defineProperty(crypto, "randomUUID", original);
    else delete (crypto as unknown as { randomUUID?: unknown }).randomUUID;
  }
});

test("white-on-white without visible borders is never supported by document confidence alone", async () => {
  const { countSupportedEdges } =
    await import("../src/shared/camera/boundaryEvidence");
  const w = 200,
    h = 300,
    rgba = new Uint8ClampedArray(w * h * 4).fill(255);
  const q = {
    topLeft: { x: 0.1, y: 0.1 },
    topRight: { x: 0.9, y: 0.1 },
    bottomRight: { x: 0.9, y: 0.9 },
    bottomLeft: { x: 0.1, y: 0.9 },
  };
  assert.equal(countSupportedEdges(rgba, w, h, q), 0);
  for (let y = 30; y < 270; y++)
    for (let x = 20; x < 180; x++) {
      const i = (y * w + x) * 4;
      rgba[i] = 255;
      rgba[i + 1] = 250;
      rgba[i + 2] = 232;
    }
  assert.equal(countSupportedEdges(rgba, w, h, q), 4);
});
