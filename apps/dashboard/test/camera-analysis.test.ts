import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_GUIDE_RECT,
  computeFrameMotion,
  evaluateFrameQuality,
  rgbaToGrayscale,
} from "../src/features/volunteer/camera/frameAnalysis";

function createSyntheticFrame(
  width: number,
  height: number,
  options: {
    bgValue: number;
    paperValue: number;
    hasPaper: boolean;
    sharpText: boolean;
  },
): Uint8Array {
  const gray = new Uint8Array(width * height);
  gray.fill(options.bgValue);

  if (!options.hasPaper) return gray;

  const left = Math.round(DEFAULT_GUIDE_RECT.x * width);
  const top = Math.round(DEFAULT_GUIDE_RECT.y * height);
  const right = Math.round(
    (DEFAULT_GUIDE_RECT.x + DEFAULT_GUIDE_RECT.width) * width,
  );
  const bottom = Math.round(
    (DEFAULT_GUIDE_RECT.y + DEFAULT_GUIDE_RECT.height) * height,
  );

  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      let val = options.paperValue;
      if (options.sharpText && y % 6 === 0 && x > left + 10 && x < right - 10) {
        val = x % 3 === 0 ? 45 : options.paperValue;
      }
      gray[y * width + x] = val;
    }
  }
  return gray;
}

test("선명하고 모서리가 맞은 편지 프레임은 ready=true를 반환한다", () => {
  const width = 240;
  const height = 320;
  const frame = createSyntheticFrame(width, height, {
    bgValue: 95,
    paperValue: 230,
    hasPaper: true,
    sharpText: true,
  });

  const result = evaluateFrameQuality(frame, width, height, frame);
  assert.equal(result.brightnessStatus, "ok");
  assert.equal(result.edgeOk, true);
  assert.equal(result.sharpnessOk, true);
  assert.equal(result.steady, true);
  assert.equal(result.ready, true);
  assert.equal(result.message, "✓ 가장자리 인식 · 선명도 OK");
});

test("흐린 편지(고주파 텍스트 없음)는 sharpnessOk=false로 판별한다", () => {
  const width = 240;
  const height = 320;
  const frame = createSyntheticFrame(width, height, {
    bgValue: 95,
    paperValue: 225,
    hasPaper: true,
    sharpText: false,
  });

  const result = evaluateFrameQuality(frame, width, height, frame);
  assert.equal(result.edgeOk, true);
  assert.equal(result.sharpnessOk, false);
  assert.equal(result.ready, false);
});

test("배경과 종이 경계가 없는 균일 화면은 edgeOk=false로 판별한다", () => {
  const width = 240;
  const height = 320;
  const frame = createSyntheticFrame(width, height, {
    bgValue: 130,
    paperValue: 130,
    hasPaper: false,
    sharpText: false,
  });

  const result = evaluateFrameQuality(frame, width, height, frame);
  assert.equal(result.edgeOk, false);
  assert.equal(result.ready, false);
});

test("어두운 환경은 brightnessStatus=too-dark를 반환한다", () => {
  const width = 120;
  const height = 160;
  const frame = new Uint8Array(width * height).fill(18);
  const result = evaluateFrameQuality(frame, width, height, frame);
  assert.equal(result.brightnessStatus, "too-dark");
  assert.equal(result.ready, false);
});

test("프레임 간 움직임이 크면 steady=false로 판별한다", () => {
  const width = 120;
  const height = 160;
  const prev = createSyntheticFrame(width, height, {
    bgValue: 90,
    paperValue: 220,
    hasPaper: true,
    sharpText: true,
  });
  const curr = new Uint8Array(prev.length).fill(160);
  const motion = computeFrameMotion(prev, curr, width, height);
  assert.ok(motion > 20);
  const result = evaluateFrameQuality(curr, width, height, prev);
  assert.equal(result.steady, false);
  assert.equal(result.ready, false);
});

test("rgbaToGrayscale은 Rec.601 휘도로 변환한다", () => {
  const rgba = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]);
  const gray = rgbaToGrayscale(rgba);
  assert.equal(gray[0], 255);
  assert.equal(gray[1], 0);
});
