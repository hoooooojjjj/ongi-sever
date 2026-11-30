import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { judgeNecessity } from "../src/modules/ai/analysis/necessity.analyzer";
import { AnalysisTestService as NecessityTestService } from "../src/modules/ai/analysis/analysis-test.service";
import { AnalysisService } from "../src/modules/ai/analysis/analysis.service";
import { Transcript } from "../src/modules/ai/analysis/analysis.types";
import { createApp } from "../src/app";
import { config } from "./support";
import { necessityCases } from "../src/modules/ai/analysis/necessity.cases";
function transcript(text = "😀\n답장 감사합니다."): Transcript {
  return {
    ref: {
      role: "incoming",
      ocrJobId: randomUUID(),
      resultVersion: 1,
      contentHash: "test",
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
function model(transform: (output: any) => any = (x) => x): typeof fetch {
  return async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    assert.ok(!JSON.stringify(body).includes("inlineData"));
    const page = JSON.parse(body.contents[0].parts[0].text).pages[0];
    return Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: {
            parts: [
              {
                text: JSON.stringify(
                  transform({
                    recommendation: "possibly_not_needed",
                    summary: "감사만 있는 글입니다.",
                    evidence: [
                      {
                        segmentId:
                          page.segments.find((s: any) =>
                            s.text.includes("감사"),
                          )?.segmentId ?? page.segments[0].segmentId,
                        guidelineClauseId: "T4",
                      },
                    ],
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
test("necessity uses text-only request and computes Unicode offsets with null confidence", async () => {
  const t = transcript();
  const result = await judgeNecessity(
    [t],
    "synthetic",
    "gemini-test",
    new AbortController().signal,
    model(),
  );
  assert.equal(result.result.confidence, null);
  assert.equal(result.result.evidence[0].start, 2);
  assert.equal(
    result.analyzer.guidelineVersion,
    "temporary-reply-necessity-v1",
  );
  assert.equal(necessityCases.length, 18);
});
test("snapshot necessity extracts validated keywords in the same call without changing classification", async () => {
  let calls = 0;
  const response = model((value) => ({
    ...value,
    keywords: ["감사", "관계", "감사"],
  }));
  const result = await judgeNecessity(
    [transcript()],
    "synthetic",
    "gemini-test",
    new AbortController().signal,
    async (url, init) => {
      calls++;
      const body = JSON.parse(String(init?.body));
      assert.ok(
        body.generationConfig.responseJsonSchema.required.includes("keywords"),
      );
      return response(url, init);
    },
    true,
  );
  assert.equal(calls, 1);
  assert.deepEqual(result.keywords, ["친구 및 대인관계"]);
  assert.equal(result.result.recommendation, "possibly_not_needed");
  assert.equal(result.result.confidence, null);
  assert.ok(!("keywords" in result.result));
  await assert.rejects(
    judgeNecessity(
      [transcript()],
      "synthetic",
      "gemini-test",
      new AbortController().signal,
      model((value) => ({
        ...value,
        keywords: ["1", "2", "3", "4", "5", "6"],
      })),
      true,
    ),
    (e: any) => e.code === "ANALYSIS_INVALID_OUTPUT",
  );
});
test("necessity rejects fabricated and uncertain segment evidence and unknown clauses", async () => {
  for (const [t, change] of [
    [
      transcript(),
      (o: any) => ({
        ...o,
        evidence: [{ ...o.evidence[0], segmentId: "FAKE" }],
      }),
    ],
    [
      transcript(),
      (o: any) => ({
        ...o,
        evidence: [{ ...o.evidence[0], guidelineClauseId: "FAKE" }],
      }),
    ],
  ] as const)
    await assert.rejects(() =>
      judgeNecessity(
        [t],
        "key",
        "gemini-test",
        new AbortController().signal,
        model(change),
      ),
    );
  const t = transcript();
  t.pages[0].uncertain = [{ quote: "감사합니다", note: "불확실" }];
  await assert.rejects(
    () =>
      judgeNecessity(
        [t],
        "key",
        "gemini-test",
        new AbortController().signal,
        model(),
      ),
    /ANALYSIS_UNCERTAIN_EVIDENCE/,
  );
});
test("necessity keeps transport failure, refusal, truncation and malformed output distinct from judgments", async () => {
  for (const fetcher of [
    async () => Response.json({}, { status: 429 }),
    async () => Response.json({ candidates: [{ finishReason: "MAX_TOKENS" }] }),
    async () => Response.json({ candidates: [] }),
    async () => {
      throw new Error("secret provider body");
    },
  ]) {
    await assert.rejects(
      () =>
        judgeNecessity(
          [transcript()],
          "key",
          "gemini-test",
          new AbortController().signal,
          fetcher as typeof fetch,
        ),
      (e) => e instanceof Error && !e.message.includes("secret"),
    );
  }
});
test("necessity service reads OCR only, shares judgment path, validates input, and releases timeout slot", async () => {
  const previous = global.fetch;
  global.fetch = model();
  let reads = 0;
  const c = config({
    REPLY_NECESSITY_MODE: "temporary",
    GEMINI_API_KEY: "synthetic",
    ANALYSIS_TIMEOUT_MS: "20",
  });
  const t = transcript();
  const repo = {
    transcript: async (principal: string, ref: any) => {
      assert.equal(principal, "alpha");
      assert.equal(ref.resultVersion, 1);
      reads++;
      return t;
    },
  } as unknown as AnalysisService;
  const service = new NecessityTestService(c, repo);
  try {
    const a = await service.run("alpha", { text: t.pages[0].text });
    const b = await service.run("alpha", {
      ocrJobId: t.ref.ocrJobId,
      resultVersion: 1,
    });
    assert.equal(a.result.recommendation, b.result.recommendation);
    assert.equal(b.persisted, false);
    assert.equal(reads, 1);
    await assert.rejects(
      () =>
        service.run("alpha", {
          text: "x",
          ocrJobId: t.ref.ocrJobId,
          resultVersion: 1,
        }),
      /INVALID_ANALYSIS_REQUEST/,
    );
    await assert.rejects(
      () => service.run("alpha", { text: "x".repeat(20001) }),
      /ANALYSIS_INPUT_LIMIT/,
    );
    global.fetch = async () => new Promise(() => {});
    const pending = service.run("alpha", { text: "hello" });
    await assert.rejects(
      () => service.run("alpha", { text: "hello" }),
      /ANALYSIS_BUSY/,
    );
    await assert.rejects(() => pending, /ANALYSIS_TIMEOUT/);
    global.fetch = model();
    await service.run("alpha", { text: t.pages[0].text });
  } finally {
    global.fetch = previous;
  }
});
test("necessity HTTP auth and opt-in, 128KiB parser, no storage operations", async () => {
  const previous = global.fetch;
  global.fetch = model();
  const { app } = await createApp(
    config({ REPLY_NECESSITY_MODE: "temporary", GEMINI_API_KEY: "synthetic" }),
    { logger: false },
  );
  await app.init();
  try {
    const api = request(app.getHttpServer());
    const url = "/v1/analysis/reply-necessity/test";
    await api.post(url).send({ text: "x" }).expect(401);
    const response = await api
      .post(url)
      .set("X-API-Key", config().keys.alpha)
      .send({ text: "😀 答장 감사합니다.".replace("答", "답") })
      .expect(200);
    assert.equal(response.body.persisted, false);
    assert.equal(response.body.testOnly, true);
    await api
      .post(url)
      .set("X-API-Key", config().keys.alpha)
      .send({ text: "x".repeat(140000) })
      .expect(413);
    await api
      .post(url)
      .set("X-API-Key", config().keys.alpha)
      .set("Content-Type", "application/json")
      .send("{")
      .expect(400);
  } finally {
    await app.close();
    global.fetch = previous;
  }
  const { app: off } = await createApp(config(), { logger: false });
  await off.init();
  try {
    await request(off.getHttpServer())
      .post("/v1/analysis/reply-necessity/test")
      .set("X-API-Key", config().keys.alpha)
      .send({ text: "hello" })
      .expect(503);
  } finally {
    await off.close();
  }
});

test("segment selection preserves long multi-paragraph text and distinguishes duplicate quotations", async () => {
  const text =
    "😀 인사입니다.\r\n\r\n" +
    "연인의 일자리 준비가 길어져 무슨 말을 해야 할지 고민됩니다. ".repeat(25) +
    "\n답장 감사합니다.\n답장 감사합니다.";
  const t = transcript(text);
  const fetcher: typeof fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    const segments = JSON.parse(body.contents[0].parts[0].text).pages[0]
      .segments;
    assert.equal(
      new Set(segments.map((s: any) => s.segmentId)).size,
      segments.length,
    );
    assert.ok(segments.every((s: any) => Array.from(s.text).length <= 400));
    return Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: {
            parts: [
              {
                text: JSON.stringify({
                  recommendation: "reply_needed",
                  summary: "위로와 대화가 필요한 고민입니다.",
                  evidence: [
                    {
                      segmentId: segments[1].segmentId,
                      guidelineClauseId: "T1",
                    },
                    {
                      segmentId: segments.at(-1).segmentId,
                      guidelineClauseId: "T1",
                    },
                  ],
                }),
              },
            ],
          },
        },
      ],
    });
  };
  const response = await judgeNecessity(
    [t],
    "synthetic",
    "gemini-test",
    new AbortController().signal,
    fetcher,
  );
  for (const e of response.result.evidence)
    assert.equal(Array.from(text).slice(e.start, e.end).join(""), e.quote);
  assert.equal(
    response.result.evidence.at(-1)!.start,
    Array.from(text.slice(0, text.lastIndexOf("답장 감사합니다."))).length,
  );
});
