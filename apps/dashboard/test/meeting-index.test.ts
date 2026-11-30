import assert from "node:assert/strict";
import test from "node:test";
import {
  meetingIndex,
  meetingResultLabel,
} from "../src/features/meetings/meetingIndex";
import { sampleLetter } from "../src/features/prototype/fixtures";
import type { Folder } from "../src/features/prototype/model";

test("meeting index shows extracting placeholder when address is not extracted yet without changing the stored ID", () => {
  const letter = sampleLetter(1, "F-1", "2026-11-05T05:00:00.000Z", "광주");
  const before = letter.id;
  const first = meetingIndex(letter);
  const shortId = letter.id
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 4)
    .toLowerCase();
  assert.equal(first.synthetic, false);
  assert.equal(first.title, "주소 추출 중..");
  assert.equal(first.code, `W-주소추출중-${shortId}-261105·1400`);
  assert.deepEqual(meetingIndex(letter), first);
  assert.equal(letter.id, before);
});

test("real address or email takes precedence and folder collection time forms the display code", () => {
  const letter = sampleLetter(1, "F-1", "2026-11-06T01:00:00.000Z", "서울");
  const folder: Folder = {
    id: "F-1",
    region: "서울",
    collectedAt: "2026-11-05T05:00:00.000Z",
    receivedAt: letter.receivedAt,
    volunteer: "시연 봉사자",
  };
  letter.senderEmail = "writer@example.test";
  assert.deepEqual(meetingIndex(letter, folder), {
    title: "writer@example.test",
    code: "W-writer@example.test-261105·1400",
    synthetic: false,
  });
  letter.senderAddress = "서울 가상구 실제 입력로 12";
  assert.equal(meetingIndex(letter, folder).title, letter.senderAddress);
  assert.equal(
    meetingIndex(letter, folder).code,
    "W-서울가상구실제입력로12-261105·1400",
  );
  assert.equal(meetingIndex(letter, folder).synthetic, false);

  letter.senderPostalCode = "04915";
  assert.deepEqual(meetingIndex(letter, folder), {
    title: "서울 가상구 실제 입력로 12(04915)",
    code: "W-서울가상구실제입력로12-04915-261105·1400",
    synthetic: false,
  });

  delete letter.senderAddress;
  delete letter.senderPostalCode;
  delete letter.senderEmail;
  letter.addressStatus = "missing";
  const shortId = letter.id
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 4)
    .toLowerCase();
  assert.deepEqual(meetingIndex(letter, folder), {
    title: "주소 미기재",
    code: `W-주소미기재-${shortId}-261105·1400`,
    synthetic: false,
  });
});

test("completed result wording distinguishes high-risk decisions from normal conversion", () => {
  assert.equal(
    meetingResultLabel("전문 상담가 답장"),
    "고위험군 · 전문 상담가",
  );
  assert.equal(
    meetingResultLabel("외부 기관 연계"),
    "고위험군 · 외부 기관 연계",
  );
  assert.equal(meetingResultLabel("일반 편지로 전환"), "일반 편지로 전환");
});
