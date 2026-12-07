import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ConflictException } from "@nestjs/common";
import request from "supertest";
import { judgeRisk } from "../src/modules/ai/analysis/risk.analyzer";
import { AnalysisTestService } from "../src/modules/ai/analysis/analysis-test.service";
import { AnalysisTestGate } from "../src/modules/ai/analysis/analysis-test-gate";
import { AnalysisService } from "../src/modules/ai/analysis/analysis.service";
import { Transcript } from "../src/modules/ai/analysis/analysis.types";
import { riskCases } from "../src/modules/ai/analysis/risk.cases";
import { createApp } from "../src/app";
import { config } from "./support";
function input(
  text = "😀\r\n아무 희망이 없고 일상을 유지하기 어렵습니다.",
): Transcript {
  return {
    ref: {
      role: "incoming",
      ocrJobId: randomUUID(),
      resultVersion: 1,
      contentHash: "synthetic",
    },
    pages: [
      {
        pageId: randomUUID(),
        position: 0,
        text,
        quality: "needs_review",
        warnings: [],
        uncertain: [],
      },
    ],
  };
}
function provider(
  recommendation = "priority_review",
  transform: (x: any) => any = (x) => x,
): typeof fetch {
  return async (url, init) => {
    assert.match(String(url), /^https:\/\/generativelanguage.googleapis.com\//);
    const body = JSON.parse(String(init?.body));
    assert.equal(body.generationConfig.maxOutputTokens, 2048);
    assert.ok(!JSON.stringify(body).includes("inlineData"));
    assert.deepEqual(
      body.generationConfig.responseJsonSchema.properties.recommendation.enum,
      ["priority_review", "no_signal_detected", "undetermined"],
    );
    const segment = JSON.parse(
      body.contents[0].parts[0].text,
    ).pages[0].segments.at(-1);
    return Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: {
            parts: [
              {
                text: JSON.stringify(
                  transform({
                    recommendation,
                    summary: "임시 기준에 따른 직원 검토 추천입니다.",
                    evidence:
                      recommendation === "priority_review"
                        ? [
                            {
                              segmentId: segment.segmentId,
                              guidelineClauseId: "R4",
                            },
                          ]
                        : [],
                  }),
                ),
              },
            ],
          },
        },
      ],
    });
  };
}
test("risk engine restores exact Unicode evidence and uses its own guideline and result schema", async () => {
  const t = input();
  const out = await judgeRisk(
    [t],
    "synthetic",
    "gemini-test",
    new AbortController().signal,
    provider(),
  );
  assert.equal(out.analyzer.guidelineVersion, "ongi-risk-v2");
  assert.deepEqual(out.analyzer.clauseIds, [
    "R1",
    "R2",
    "R3",
    "R4",
    "R5",
    "R6",
    "R7",
  ]);
  assert.equal(out.result.confidence, null);
  assert.equal(out.result.recommendation, "priority_review");
  assert.equal(out.result.riskTier, "mental_health_review");
  const e = out.result.evidence[0];
  assert.equal(
    Array.from(t.pages[0].text).slice(e.start, e.end).join(""),
    e.quote,
  );
  assert.equal(e.start, 3);
  assert.equal(riskCases.length, 18);
  assert.equal(new Set(riskCases.map((c) => c.id)).size, 18);
});
test("risk engine returns confidence score when provided by model", async () => {
  const t = input();
  const out = await judgeRisk(
    [t],
    "synthetic",
    "gemini-test",
    new AbortController().signal,
    provider("priority_review", (x) => ({ ...x, confidence: 82 })),
  );
  assert.equal(out.result.confidence, 82);
  assert.equal(out.result.recommendation, "priority_review");
});
test("risk no-signal is not blocked by generic review quality and respects Gemini judgment for partial unreadable or uncertain content", async () => {
  const clean = input("친구와 다퉈서 고민입니다.");
  assert.equal(
    (
      await judgeRisk(
        [clean],
        "key",
        "gemini-test",
        new AbortController().signal,
        provider("no_signal_detected"),
      )
    ).result.recommendation,
    "no_signal_detected",
  );
  for (const t of [
    input("일부는 [판독불가]입니다."),
    input("읽을 수 있는 문장"),
  ]) {
    if (!t.pages[0].text.includes("[판독불가]"))
      t.pages[0].uncertain = [{ quote: "문장", note: "불확실" }];
    assert.equal(
      (
        await judgeRisk(
          [t],
          "key",
          "gemini-test",
          new AbortController().signal,
          provider("no_signal_detected"),
        )
      ).result.recommendation,
      "no_signal_detected",
    );
    assert.equal(
      (
        await judgeRisk(
          [t],
          "key",
          "gemini-test",
          new AbortController().signal,
          provider("undetermined"),
        )
      ).result.recommendation,
      "undetermined",
    );
  }
  let calls = 0;
  const unread = await judgeRisk(
    [input("[판독불가]")],
    "key",
    "gemini-test",
    new AbortController().signal,
    async () => {
      calls++;
      throw new Error();
    },
  );
  assert.equal(unread.result.recommendation, "undetermined");
  assert.equal(calls, 0);
  const positive = input("읽히는 고민입니다.\n판독이 [판독불가]");
  const fetcher = provider("priority_review", (o) => ({
    ...o,
    evidence: [{ segmentId: "S1", guidelineClauseId: "R4" }],
  }));
  assert.equal(
    (
      await judgeRisk(
        [positive],
        "key",
        "gemini-test",
        new AbortController().signal,
        fetcher,
      )
    ).result.recommendation,
    "priority_review",
  );
});
test("risk refuses invented segments, invalid clauses, uncertain evidence and classifications from another analyzer", async () => {
  for (const change of [
    (o: any) => ({
      ...o,
      evidence: [{ segmentId: "FAKE", guidelineClauseId: "R1" }],
    }),
    (o: any) => ({
      ...o,
      evidence: [{ ...o.evidence[0], guidelineClauseId: "FAKE" }],
    }),
    (o: any) => ({ ...o, recommendation: "reply_needed" }),
    (o: any) => ({ ...o, evidence: [] }),
  ])
    await assert.rejects(() =>
      judgeRisk(
        [input()],
        "key",
        "gemini-test",
        new AbortController().signal,
        provider("priority_review", change),
      ),
    );
  const t = input();
  t.pages[0].uncertain = [{ quote: "일상을", note: "불확실" }];
  await assert.rejects(
    () =>
      judgeRisk(
        [t],
        "key",
        "gemini-test",
        new AbortController().signal,
        provider(),
      ),
    /ANALYSIS_UNCERTAIN_EVIDENCE/,
  );
});
test("risk and necessity share one slot; failures and timeout release it, and OCR lookup cannot bypass version checks", async () => {
  const before = global.fetch;
  const c = config({
    RISK_MODE: "temporary",
    REPLY_NECESSITY_MODE: "temporary",
    GEMINI_API_KEY: "synthetic",
    ANALYSIS_TIMEOUT_MS: "20",
  });
  const gate = new AnalysisTestGate();
  let reads = 0;
  const t = input();
  const reader = {
    transcript: async (principal: string, ref: any) => {
      reads++;
      assert.equal(principal, "alpha");
      assert.equal(ref.role, "incoming");
      if (ref.resultVersion !== 1)
        throw new ConflictException("OCR_VERSION_MISMATCH");
      return t;
    },
  } as unknown as AnalysisService;
  const a = new AnalysisTestService(c, reader, gate);
  const b = new AnalysisTestService(c, reader, gate);
  try {
    global.fetch = async () => new Promise(() => {});
    const pending = a.run("alpha", { text: "힘든 마음이 있습니다." }, "risk");
    await assert.rejects(
      () => b.run("alpha", { text: "감사합니다." }),
      /ANALYSIS_BUSY/,
    );
    await assert.rejects(() => pending, /ANALYSIS_TIMEOUT/);
    global.fetch = provider();
    const out = await a.run(
      "alpha",
      { ocrJobId: t.ref.ocrJobId, resultVersion: 1 },
      "risk",
    );
    assert.equal(out.persisted, false);
    assert.equal(reads, 1);
    await assert.rejects(
      () =>
        a.run("alpha", { ocrJobId: t.ref.ocrJobId, resultVersion: 2 }, "risk"),
      /OCR_VERSION_MISMATCH/,
    );
    global.fetch = provider("no_signal_detected");
    await b.run("alpha", { text: "고민이 있습니다." }, "risk");
  } finally {
    global.fetch = before;
  }
});
test("risk HTTP is opt-in and authenticated, validates body/limits and never sends DB or storage requests for direct text", async () => {
  const before = global.fetch;
  global.fetch = provider();
  const { app, doc } = await createApp(
    config({ RISK_MODE: "temporary", GEMINI_API_KEY: "synthetic" }),
    { logger: false },
  );
  await app.init();
  try {
    const api = request(app.getHttpServer()),
      url = "/v1/analysis/risk/test",
      key = config().keys.alpha;
    await api.post(url).send({ text: "hello" }).expect(401);
    const result = await api
      .post(url)
      .set("X-API-Key", key)
      .send({ text: input().pages[0].text })
      .expect(200);
    assert.equal(result.body.persisted, false);
    assert.equal(result.body.testOnly, true);
    await api
      .post(url)
      .set("X-API-Key", key)
      .send({ text: "x", ocrJobId: randomUUID(), resultVersion: 1 })
      .expect(400);
    await api.post(url).set("X-API-Key", key).send({ text: " " }).expect(400);
    await api
      .post(url)
      .set("X-API-Key", key)
      .send({ text: "x".repeat(20001) })
      .expect(413);
    await api
      .post(url)
      .set("X-API-Key", key)
      .send({ text: "x".repeat(140000) })
      .expect(413);
    await api
      .post(url)
      .set("X-API-Key", key)
      .set("Content-Type", "application/json")
      .send("{")
      .expect(400);
    assert.ok(doc.paths[url]);
    assert.ok(doc.paths["/v1/analysis/rewrite/test"]);
  } finally {
    await app.close();
    global.fetch = before;
  }
  const { app: off } = await createApp(config(), { logger: false });
  await off.init();
  try {
    await request(off.getHttpServer())
      .post("/v1/analysis/risk/test")
      .set("X-API-Key", config().keys.alpha)
      .send({ text: "hello" })
      .expect(503);
  } finally {
    await off.close();
  }
});

test("risk requires per-evidence reason in Gemini JSON schema and preserves restored reason", async () => {
  const t = input(
    "아무것도 하고 싶지 않아요.\n가끔은 다 그만두고 싶다는 생각이 들어요.",
  );
  let requestedRequired: string[] = [];
  const res = await judgeRisk(
    [t],
    "synthetic",
    "gemini-test",
    new AbortController().signal,
    async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      requestedRequired =
        body.generationConfig.responseJsonSchema.properties.evidence.items
          .required;
      const page = JSON.parse(body.contents[0].parts[0].text).pages[0];
      return Response.json({
        candidates: [
          {
            finishReason: "STOP",
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    recommendation: "priority_review",
                    summary: "무기력과 자살 사고 암시 표현이 확인됩니다.",
                    confidence: 88,
                    evidence: [
                      {
                        segmentId: page.segments[0].segmentId,
                        guidelineClauseId: "R4",
                        reason: "삶에 대한 심한 무기력 표현",
                      },
                      {
                        segmentId: page.segments[1].segmentId,
                        guidelineClauseId: "R1",
                        reason: "자살 사고를 암시할 수 있는 표현",
                      },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      });
    },
  );
  assert.deepEqual(requestedRequired, [
    "segmentId",
    "guidelineClauseId",
    "reason",
  ]);
  assert.equal(res.result.recommendation, "priority_review");
  assert.equal(res.result.evidence.length, 2);
  assert.equal(res.result.evidence[0].reason, "삶에 대한 심한 무기력 표현");
  assert.equal(
    res.result.evidence[1].reason,
    "자살 사고를 암시할 수 있는 표현",
  );
  assert.equal(res.result.riskTier, "immediate_crisis");
});

test("risk v2 validates structured 9-item checklist and riskTier for Tier 1 and Tier 2 priority_review", async () => {
  const t = input(
    "최근 공황장애와 우울증 진단을 받아 약을 먹는데 직장에서 증상이 심해져 출근이 무섭습니다.",
  );
  const checklist = {
    suicidalThought: "none",
    suicidalIntent: "none",
    specificPlan: "none",
    pastHistory: "none",
    depressionHopelessness: "detected",
    socialIsolation: "unclear",
    mentalHealthProblem: "detected",
    protectiveFactors: "limited",
    harmToOthers: "none",
  } as const;
  const out = await judgeRisk(
    [t],
    "synthetic",
    "gemini-test",
    new AbortController().signal,
    provider("priority_review", (o) => ({
      ...o,
      checklist,
      riskTier: "mental_health_review",
      confidence: 91,
      evidence: [
        {
          segmentId: o.evidence[0].segmentId,
          guidelineClauseId: "R7",
          reason: "공황장애·우울증 진단 및 직장 기능 저하 호소",
        },
      ],
    })),
  );
  assert.equal(out.result.recommendation, "priority_review");
  assert.equal(out.result.riskTier, "mental_health_review");
  assert.equal(out.result.confidence, 91);
  assert.deepEqual(out.result.checklist, checklist);
  assert.equal(out.result.evidence[0].guidelineClauseId, "R7");
});
