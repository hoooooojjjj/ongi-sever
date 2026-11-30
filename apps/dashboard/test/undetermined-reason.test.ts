import assert from "node:assert/strict";
import test from "node:test";
import type { MvpDocument, MvpRun } from "@ongi/contracts";
import {
  buildUndeterminedDetails,
  resolveDisplayConfidence,
} from "../src/features/incoming-letters/undeterminedReason";

test("buildUndeterminedDetails surfaces per-analyzer deferral summaries and uncertain OCR note", () => {
  const doc = {
    id: "doc-1",
    letterId: "letter-1",
    pages: [
      {
        id: "p-1",
        text: "안녕하세요 [판독불가] 고민이 있어요",
        warnings: ["UNCERTAIN_TRANSCRIPTION"],
        uncertain: [{ quote: "[판독불가]", note: "흐림" }],
      },
    ],
  } as unknown as MvpDocument;

  const runs = [
    {
      id: "run-risk",
      documentId: "doc-1",
      kind: "risk",
      status: "completed",
      output: {
        result: {
          recommendation: "undetermined",
          summary:
            "일부 문구가 판독 불가하여 고위험 여부를 확정할 수 없습니다.",
          evidence: [],
        },
      },
    },
    {
      id: "run-nec",
      documentId: "doc-1",
      kind: "replyNecessity",
      status: "completed",
      output: {
        result: {
          recommendation: "reply_needed",
          summary: "진로 고민에 대한 위로와 답장이 필요합니다.",
          evidence: [],
        },
      },
    },
  ] as unknown as MvpRun[];

  const details = buildUndeterminedDetails(doc, runs);
  assert.equal(details.hasUncertainOcr, true);
  assert.equal(details.items.length, 2);
  assert.deepEqual(details.items[0], {
    kind: "risk",
    label: "고위험 신호 분석",
    statusLabel: "판단 유보",
    deferred: true,
    summary: "일부 문구가 판독 불가하여 고위험 여부를 확정할 수 없습니다.",
  });
  assert.deepEqual(details.items[1], {
    kind: "replyNecessity",
    label: "답장 필요성 분석",
    statusLabel: "답장 필요",
    deferred: false,
    summary: "진로 고민에 대한 위로와 답장이 필요합니다.",
  });
});

test("buildUndeterminedDetails returns empty items cleanly when MVP runs are unavailable", () => {
  const details = buildUndeterminedDetails(undefined, undefined);
  assert.deepEqual(details, { items: [], hasUncertainOcr: false });
});

test("resolveDisplayConfidence averages risk and replyNecessity confidences and caps at 99", () => {
  const doc = {
    id: "doc-1",
    letterId: "letter-1",
    pages: [],
  } as unknown as MvpDocument;
  const makeRuns = (riskConf: number | null, necConf: number | null) =>
    [
      {
        id: "r1",
        documentId: "doc-1",
        kind: "risk",
        status: "completed",
        output: {
          result: {
            recommendation: "no_signal_detected",
            confidence: riskConf,
          },
        },
      },
      {
        id: "r2",
        documentId: "doc-1",
        kind: "replyNecessity",
        status: "completed",
        output: {
          result: { recommendation: "reply_needed", confidence: necConf },
        },
      },
    ] as unknown as MvpRun[];

  assert.equal(resolveDisplayConfidence(100, doc, makeRuns(100, 95)), 98);
  assert.equal(resolveDisplayConfidence(100, doc, makeRuns(100, 100)), 99);
  assert.equal(resolveDisplayConfidence(100, undefined, undefined), 99);
  assert.equal(resolveDisplayConfidence(null, doc, makeRuns(null, null)), null);
});
