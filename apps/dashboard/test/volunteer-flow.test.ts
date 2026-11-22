import assert from "node:assert/strict";
import test from "node:test";
import {
  currentKstDateTimeLocal,
  formatBatchLabel,
  formatCollectedShort,
} from "../src/features/volunteer/format";
import { assessCapturedPhoto } from "../src/shared/camera/frameAnalysis";

test("formatCollectedShort는 V-04 부제 형식(지역 · MM.DD(요일) HH:mm 수거)을 반환한다", () => {
  assert.equal(
    formatCollectedShort("2026-11-12T13:30", "대구"),
    "대구 · 11.12(목) 13:30 수거",
  );
  assert.equal(
    formatCollectedShort("2026-11-12T04:30:00.000Z", "대구"),
    "대구 · 11.12(목) 13:30 수거",
  );
});

test("formatBatchLabel은 V-07 묶음 형식(YY.MM.DD.(요일).HH:mm.지역)을 반환한다", () => {
  assert.equal(
    formatBatchLabel("2026-11-12T13:30", "대구"),
    "26.11.12.(목).13:30.대구",
  );
  assert.equal(
    formatBatchLabel("2026-11-12T04:30:00.000Z", "부산"),
    "26.11.12.(목).13:30.부산",
  );
});

test("currentKstDateTimeLocal은 UTC ISO 시각을 한국 시간 datetime-local 문자열로 변환한다", () => {
  assert.equal(
    currentKstDateTimeLocal("2026-11-12T04:30:00.000Z"),
    "2026-11-12T13:30",
  );
});

test("assessCapturedPhoto는 서버 주입용 임계치(CaptureQualityThresholds) 오버라이드를 반영한다", () => {
  const width = 120;
  const height = 160;
  // 중간 선명도 패턴 생성
  const gray = new Uint8Array(width * height).fill(180);
  for (let y = 20; y < 140; y += 6) {
    for (let x = 20; x < 100; x += 4) {
      gray[y * width + x] = 150;
    }
  }
  const quad = {
    topLeft: { x: 0.1, y: 0.1 },
    topRight: { x: 0.9, y: 0.1 },
    bottomRight: { x: 0.9, y: 0.9 },
    bottomLeft: { x: 0.1, y: 0.9 },
  };

  const relaxed = assessCapturedPhoto(gray, width, height, quad, 0, {
    minSharpness: 5,
  });
  assert.equal(relaxed.passed, true);

  const strict = assessCapturedPhoto(gray, width, height, quad, 0, {
    minSharpness: relaxed.sharpnessScore + 100,
  });
  assert.equal(strict.passed, false);
  assert.ok(strict.issues.includes("blur"));
});
