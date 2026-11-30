import assert from "node:assert/strict";
import test from "node:test";
import { sampleLetter, sampleReply } from "../src/features/prototype/fixtures";
import { replyIndex } from "../src/features/reply-review/replyIndex";
import { sortReplyReview } from "../src/features/reply-review/replyReviewOrder";

test("reply index uses the source address or email and keeps the stored ID separate", () => {
  const letter = sampleLetter(0, "F-DEMO", "2026-11-30T03:00:00Z", "서울");
  letter.senderAddress = "서울 관악구 신림로 3";
  const reply = sampleReply(
    letter.id,
    "시연 우체부",
    letter.receivedAt,
    "rewrite",
  );
  const folder = {
    id: "F-DEMO",
    region: "서울",
    collectedAt: "2026-11-29T03:00:00Z",
    receivedAt: letter.receivedAt,
    volunteer: "시연 봉사자",
  };
  assert.equal(replyIndex(reply, letter, folder).title, letter.senderAddress);
  assert.match(
    replyIndex(reply, letter, folder).code,
    /^R-서울관악구신림로3-261129·1200$/,
  );
  assert.equal(reply.id.startsWith("R-"), true);

  letter.senderPostalCode = "08787";
  assert.deepEqual(replyIndex(reply, letter, folder), {
    title: "서울 관악구 신림로 3(08787)",
    code: "R-서울관악구신림로3-08787-261129·1200",
    synthetic: false,
  });
  delete letter.senderPostalCode;

  delete letter.senderAddress;
  letter.senderEmail = "sender@example.test";
  assert.equal(replyIndex(reply, letter, folder).title, letter.senderEmail);
  delete letter.senderEmail;
  assert.equal(replyIndex(reply, letter, folder).title, "주소 추출 중..");
  assert.match(
    replyIndex(reply, letter, folder).code,
    /^R-주소추출중-[a-z0-9]{4}-261129·1200$/,
  );

  letter.addressStatus = "missing";
  assert.equal(replyIndex(reply, letter, folder).title, "주소 미기재");
  assert.match(
    replyIndex(reply, letter, folder).code,
    /^R-주소미기재-[a-z0-9]{4}-261129·1200$/,
  );
});

test("reply list keeps urgent groups before date sorting and analysis in progress last", () => {
  const now = "2026-11-30T03:00:00Z";
  const unreadable = sampleReply("A-1", "우체부", now, "unreadable");
  const rewrite = sampleReply("A-2", "우체부", now, "rewrite");
  const pass = sampleReply("A-3", "우체부", now, "pass");
  const analyzing = sampleReply("A-4", "우체부", now, "analyzing");
  rewrite.submittedAt = "2026-11-29T03:00:00Z";
  assert.deepEqual(
    sortReplyReview([pass, analyzing, rewrite, unreadable], "recent"),
    [unreadable, rewrite, pass, analyzing],
  );
});
