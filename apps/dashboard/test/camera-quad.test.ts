import assert from "node:assert/strict";
import test from "node:test";
import { evaluateFrameQuality } from "../src/shared/camera/frameAnalysis";
import {
  computeCoverCropRect,
  computeQuadAreaRatio,
  evaluateQuadPlacement,
  smoothQuad,
  type DocumentQuad,
} from "../src/shared/camera/quadValidation";

function makeRectQuad(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): DocumentQuad {
  return {
    topLeft: { x: x1, y: y1 },
    topRight: { x: x2, y: y1 },
    bottomRight: { x: x2, y: y2 },
    bottomLeft: { x: x1, y: y2 },
  };
}

test("화면 안에 잘리지 않고 적당한 크기의 편지 사각형은 ok를 반환한다", () => {
  // 약간 치우치고 회전된 55% 면적 사각형 (고정 가이드에 딱 맞지 않아도 통과)
  const quad: DocumentQuad = {
    topLeft: { x: 0.16, y: 0.12 },
    topRight: { x: 0.88, y: 0.16 },
    bottomRight: { x: 0.84, y: 0.84 },
    bottomLeft: { x: 0.14, y: 0.8 },
  };

  const result = evaluateQuadPlacement(quad);
  assert.equal(result.status, "ok");
  assert.ok(result.areaRatio > 0.4 && result.areaRatio < 0.7);
});

test("한 모서리라도 화면 경계(2% 미만)에 닿으면 clipped를 반환한다", () => {
  const quad = makeRectQuad(0.01, 0.15, 0.85, 0.85);
  const result = evaluateQuadPlacement(quad);
  assert.equal(result.status, "clipped");
  assert.match(result.message, /잘리지 않게/);
});

test("면적이 16% 미만으로 너무 작으면 too-small을 반환한다", () => {
  const quad = makeRectQuad(0.35, 0.35, 0.65, 0.65); // 0.3 * 0.3 = 0.09
  const result = evaluateQuadPlacement(quad);
  assert.equal(result.status, "too-small");
  assert.match(result.message, /가까이/);
});

test("면적이 88%를 넘겨 너무 크면 too-large를 반환한다", () => {
  const quad = makeRectQuad(0.03, 0.03, 0.97, 0.97); // 0.94 * 0.94 = 0.8836
  const result = evaluateQuadPlacement(quad);
  assert.equal(result.status, "too-large");
  assert.match(result.message, /멀리/);
});

test("오목하거나 극단적으로 찌그러진 사각형은 invalid-shape를 반환한다", () => {
  const bowtie: DocumentQuad = {
    topLeft: { x: 0.2, y: 0.2 },
    topRight: { x: 0.8, y: 0.8 },
    bottomRight: { x: 0.8, y: 0.2 },
    bottomLeft: { x: 0.2, y: 0.8 },
  };
  const result = evaluateQuadPlacement(bowtie);
  assert.equal(result.status, "invalid-shape");
});

test("quad가 null이면 not-found를 반환한다", () => {
  const result = evaluateQuadPlacement(null);
  assert.equal(result.status, "not-found");
});

test("computeCoverCropRect는 object-fit: cover 비율 크롭을 정확히 계산한다", () => {
  // 16:9 가로 비디오(1920x1080)를 9:16 세로 스테이지(360x640)에 표시할 때 좌우 크롭
  const crop = computeCoverCropRect(1920, 1080, 360, 640);
  assert.equal(crop.sy, 0);
  assert.equal(crop.sh, 1080);
  assert.ok(Math.abs(crop.sw - 607.5) < 1);
  assert.ok(Math.abs(crop.sx - (1920 - 607.5) / 2) < 1);
});

test("smoothQuad는 이전 프레임과 다음 프레임을 보간한다", () => {
  const prev = makeRectQuad(0.1, 0.1, 0.9, 0.9);
  const next = makeRectQuad(0.2, 0.2, 0.8, 0.8);
  const smoothed = smoothQuad(prev, next, 0.5);
  assert.ok(smoothed);
  assert.ok(Math.abs(smoothed.topLeft.x - 0.15) < 1e-6);
  assert.ok(Math.abs(computeQuadAreaRatio(smoothed) - 0.49) < 1e-6);
});

test("evaluateFrameQuality는 감지된 편지 사각형 내부의 선명도를 측정한다", () => {
  const w = 200;
  const h = 240;
  const gray = new Uint8Array(w * h).fill(180);
  // 감지된 사각형 내부에 글씨(고주파 패턴) 배치
  const quad = makeRectQuad(0.2, 0.2, 0.8, 0.8);
  for (let y = 60; y < 180; y += 5) {
    for (let x = 50; x < 150; x += 3) {
      gray[y * w + x] = 40;
    }
  }
  const ok = evaluateFrameQuality(gray, w, h, gray, undefined, undefined, quad);
  assert.equal(ok.edgeOk, true);
  assert.equal(ok.sharpnessOk, true);
  assert.equal(ok.ready, true);
  assert.equal(ok.placementStatus, "ok");

  // 같은 이미지여도 quad가 잘린 상태면 ready=false & clipped 안내
  const clippedQuad = makeRectQuad(0.0, 0.2, 0.8, 0.8);
  const clipped = evaluateFrameQuality(
    gray,
    w,
    h,
    gray,
    undefined,
    undefined,
    clippedQuad,
  );
  assert.equal(clipped.edgeOk, false);
  assert.equal(clipped.placementStatus, "clipped");
  assert.equal(clipped.ready, false);
});
