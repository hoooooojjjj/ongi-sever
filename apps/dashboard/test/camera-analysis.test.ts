import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_GUIDE_RECT,
  assessCapturedPhoto,
  computeFrameMotion,
  evaluateFrameQuality,
  rgbaToGrayscale,
} from "../src/shared/camera/frameAnalysis";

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
  assert.equal(result.message, "✓ 편지 인식 · 선명도 OK");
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

test("assessCapturedPhoto는 흔들림·어두움·그림자·잘림 이슈를 정확히 판별한다", () => {
  const width = 240;
  const height = 320;
  const validQuad = {
    topLeft: { x: 0.12, y: 0.14 },
    topRight: { x: 0.88, y: 0.14 },
    bottomRight: { x: 0.88, y: 0.86 },
    bottomLeft: { x: 0.12, y: 0.86 },
  };

  // 1. 정상 선명한 편지
  const sharp = createSyntheticFrame(width, height, {
    bgValue: 95,
    paperValue: 225,
    hasPaper: true,
    sharpText: true,
  });
  const okReport = assessCapturedPhoto(sharp, width, height, validQuad, 1);
  assert.equal(okReport.passed, true);
  assert.deepEqual(okReport.issues, []);

  // 2. 흐림/흔들림
  const blurry = createSyntheticFrame(width, height, {
    bgValue: 95,
    paperValue: 225,
    hasPaper: true,
    sharpText: false,
  });
  const blurReport = assessCapturedPhoto(blurry, width, height, validQuad, 2);
  assert.equal(blurReport.passed, false);
  assert.ok(blurReport.issues.includes("blur"));

  // 3. 어두움
  const dark = new Uint8Array(width * height).fill(20);
  const darkReport = assessCapturedPhoto(dark, width, height, validQuad, 0);
  assert.equal(darkReport.passed, false);
  assert.ok(darkReport.issues.includes("dark"));

  // 4. 강한 그림자 (좌측 어둡고 우측 밝음)
  const shadow = new Uint8Array(sharp);
  for (let y = 40; y < 280; y++) {
    for (let x = 30; x < 110; x++) {
      shadow[y * width + x] = 65;
    }
  }
  const shadowReport = assessCapturedPhoto(shadow, width, height, validQuad, 0);
  assert.equal(shadowReport.passed, false);
  assert.ok(shadowReport.issues.includes("shadow"));

  // 5. 잘림
  const clippedQuad = {
    ...validQuad,
    topLeft: { x: 0.0, y: 0.14 },
  };
  const clippedReport = assessCapturedPhoto(
    sharp,
    width,
    height,
    clippedQuad,
    0,
  );
  assert.equal(clippedReport.passed, false);
  assert.ok(clippedReport.issues.includes("clipped"));
});

test("여백이 많은 짧은 손편지도 타일 상위 25% 선명도 계산으로 선명하게 통과한다", () => {
  const width = 320;
  const height = 420;
  const quad = {
    topLeft: { x: 0.08, y: 0.08 },
    topRight: { x: 0.92, y: 0.08 },
    bottomRight: { x: 0.92, y: 0.92 },
    bottomLeft: { x: 0.08, y: 0.92 },
  };

  // 전체가 빈 크림색 종이이고, 상단 20% 영역에만 옅은 볼펜 글씨 획이 있는 짧은 손편지
  const sparseLetter = new Uint8Array(width * height).fill(228);
  for (let y = 70; y < 140; y += 8) {
    for (let x = 60; x < 260; x += 4) {
      sparseLetter[y * width + x] = 175;
    }
  }

  const live = evaluateFrameQuality(
    sparseLetter,
    width,
    height,
    sparseLetter,
    undefined,
    undefined,
    quad,
  );
  assert.equal(live.sharpnessOk, true);
  assert.equal(live.ready, true);

  const capture = assessCapturedPhoto(sparseLetter, width, height, quad, 2);
  assert.equal(capture.passed, true);
  assert.deepEqual(capture.issues, []);

  // 반면 실제로 초점이 나간 부드러운 그라데이션(블러) 편지는 여전히 거절된다
  const blurryLetter = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      blurryLetter[y * width + x] =
        210 + Math.round(6 * Math.sin(y / 14) * Math.cos(x / 14));
    }
  }
  const blurryLive = evaluateFrameQuality(
    blurryLetter,
    width,
    height,
    blurryLetter,
    undefined,
    undefined,
    quad,
  );
  assert.equal(blurryLive.sharpnessOk, false);
  assert.equal(blurryLive.ready, false);

  const blurryCapture = assessCapturedPhoto(
    blurryLetter,
    width,
    height,
    quad,
    2,
  );
  assert.equal(blurryCapture.passed, false);
  assert.ok(blurryCapture.issues.includes("blur"));
});
