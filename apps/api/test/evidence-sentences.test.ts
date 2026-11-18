import { test } from "node:test";
import assert from "node:assert/strict";
import { evidenceContext } from "../src/modules/ai/analysis/analysis-evidence";
import type { Transcript } from "../src/modules/ai/analysis/analysis.types";

function document(
  text: string,
  uncertain: { quote: string; note: string }[] = [],
): Transcript[] {
  return [
    {
      ref: {
        role: "incoming",
        ocrJobId: "synthetic",
        resultVersion: 1,
        contentHash: "synthetic",
      },
      pages: [
        {
          pageId: "page",
          position: 0,
          text,
          uncertain,
          quality: "unverified",
          warnings: [],
        },
      ],
    },
  ];
}
test("one-paragraph letters yield individual evidence sentences with exact Unicode offsets", () => {
  const text =
    "😀 안녕하세요. 그래도 학교는 꼭 가야 해요. 힘들어도 참고 이겨내야 어른이 돼요. 언제든 편지해 주세요.";
  const { selected, restore } = evidenceContext(document(text));
  assert.deepEqual(
    selected.map((s) => s.quote),
    [
      "😀 안녕하세요.",
      "그래도 학교는 꼭 가야 해요.",
      "힘들어도 참고 이겨내야 어른이 돼요.",
      "언제든 편지해 주세요.",
    ],
  );
  const evidence = restore({
    segmentId: selected[1].id,
    guidelineClauseId: "W3",
  });
  assert.equal(evidence.quote, "그래도 학교는 꼭 가야 해요.");
  assert.equal(
    Array.from(text).slice(evidence.start, evidence.end).join(""),
    evidence.quote,
  );
  assert.notEqual(evidence.quote, text);
});
test("sentence selection preserves CRLF, repeated sentences and uncertain evidence rejection", () => {
  const text = "  같은 문장이에요.\r\n같은 문장이에요. 불확실한 글씨예요.";
  const { selected, restore } = evidenceContext(
    document(text, [{ quote: "불확실한", note: "synthetic" }]),
  );
  const second = restore({
    segmentId: selected[1].id,
    guidelineClauseId: "T1",
  });
  assert.equal(
    second.start,
    Array.from(text.slice(0, text.lastIndexOf("같은"))).length,
  );
  assert.throws(
    () => restore({ segmentId: selected[2].id, guidelineClauseId: "T1" }),
    /ANALYSIS_UNCERTAIN_EVIDENCE/,
  );
  const long = "😀".repeat(850);
  const context = evidenceContext(document(long));
  assert.ok(context.selected.every((s) => Array.from(s.quote).length <= 400));
  assert.equal(context.selected.map((s) => s.quote).join(""), long);
});
