import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { judgeRewrite } from "../src/modules/ai/analysis/rewrite.analyzer";
import {
  rewriteTranscripts,
  RewriteTestService,
} from "../src/modules/ai/analysis/rewrite.controller";
import { AnalysisTestGate } from "../src/modules/ai/analysis/analysis-test-gate";
import { AnalysisTestService } from "../src/modules/ai/analysis/analysis-test.service";
import { AnalysisService } from "../src/modules/ai/analysis/analysis.service";
import { rewriteCases } from "../src/modules/ai/analysis/rewrite.cases";
import { createApp } from "../src/app";
import { config } from "./support";
const inputs = () =>
  rewriteTranscripts(
    "😀\n친구와 다퉈서 마음이 무거워요.",
    "친구와 다퉈 마음이 힘드셨겠어요. 무조건 사과하세요.",
  );
function provider(change: (o: any, p: any[]) => any = (o) => o): typeof fetch {
  return async (url, init) => {
    assert.match(String(url), /^https:\/\/generativelanguage.googleapis.com\//);
    const body = JSON.parse(String(init?.body));
    assert.equal(body.generationConfig.maxOutputTokens, 4096);
    assert.ok(!JSON.stringify(body).includes("inlineData"));
    const pages = JSON.parse(body.contents[0].parts[0].text).pages;
    assert.deepEqual(
      pages.map((p: any) => p.source),
      ["incoming", "reply"],
    );
    const out = change(
      {
        checks: ["W1", "W2", "W3", "W4"].map((criterionId) => ({
          criterionId,
          status: "met",
          explanation: "임시 기준상 충족합니다.",
          segmentIds: [],
        })),
      },
      pages,
    );
    return Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: { parts: [{ text: JSON.stringify(out) }] },
        },
      ],
    });
  };
}
const judge = (fetcher: typeof fetch, t = inputs()) =>
  judgeRewrite(
    t,
    "synthetic",
    "gemini-test",
    new AbortController().signal,
    fetcher,
  );
test("rewrite server aggregates pass, revision and unknown, maps both sources and preserves Unicode evidence", async () => {
  assert.equal(
    (await judge(provider())).result.recommendation,
    "pass_suggested",
  );
  assert.equal(rewriteCases.length, 18);
  const t = inputs();
  const out = await judge(
    provider((o, p) => {
      o.checks[0] = {
        ...o.checks[0],
        status: "needs_revision",
        segmentIds: [
          p[0].segments.at(-1).segmentId,
          p[1].segments[0].segmentId,
        ],
      };
      o.checks[2].status = "unknown";
      return o;
    }),
    t,
  );
  assert.equal(out.result.recommendation, "rewrite_review");
  assert.equal(out.result.confidence, null);
  for (const e of out.result.evidence) {
    const page = t
      .find((x) => x.ref.role === e.source)!
      .pages.find((p) => p.pageId === e.pageId)!;
    assert.equal(Array.from(page.text).slice(e.start, e.end).join(""), e.quote);
  }
  assert.deepEqual(
    new Set(out.result.evidence.map((e) => e.source)),
    new Set(["incoming", "reply"]),
  );
  const withConfidence = await judge(
    provider((o) => {
      o.confidence = 88;
      return o;
    }),
    t,
  );
  assert.equal(withConfidence.result.confidence, 88);
  assert.equal(withConfidence.result.recommendation, "pass_suggested");
  assert.equal(
    (
      await judge(
        provider((o) => {
          o.checks[1].status = "unknown";
          return o;
        }),
      )
    ).result.recommendation,
    "undetermined",
  );
  const noEmotion = rewriteTranscripts(
    "새해 인사를 전합니다.",
    "새해 복 많이 받으세요.",
  );
  assert.equal(
    (
      await judge(
        provider((o) => {
          o.checks[1].status = "not_applicable";
          return o;
        }),
        noEmotion,
      )
    ).result.recommendation,
    "pass_suggested",
  );
});
test("rewrite refuses missing/duplicate criteria, invalid non-applicability, forged evidence and incorrect violation sources", async () => {
  for (const change of [
    (o: any) => ({ ...o, checks: o.checks.slice(1) }),
    (o: any) => ({
      ...o,
      checks: [o.checks[0], o.checks[0], o.checks[2], o.checks[3]],
    }),
    (o: any) => {
      o.checks[2].status = "not_applicable";
      return o;
    },
    (o: any) => {
      o.checks[0].status = "needs_revision";
      return o;
    },
    (o: any, p: any[]) => {
      o.checks[0].status = "needs_revision";
      o.checks[0].segmentIds = [p[1].segments[0].segmentId];
      return o;
    },
    (o: any, p: any[]) => {
      o.checks[3].status = "needs_revision";
      o.checks[3].segmentIds = [p[0].segments[0].segmentId];
      return o;
    },
    (o: any) => {
      o.checks[2].segmentIds = ["FAKE"];
      return o;
    },
    (o: any) => ({ ...o, recommendation: "pass_suggested" }),
  ])
    await assert.rejects(() => judge(provider(change)));
});
test("rewrite preserves model pass when partial uncertain text does not block context, short-circuits unreadable input and rejects uncertain evidence", async () => {
  for (const t of [
    rewriteTranscripts("고민입니다.", "일부가 [판독불가]입니다."),
    inputs(),
  ]) {
    if (!t[1].pages[0].text.includes("[판독불가]"))
      t[1].pages[0].uncertain = [{ quote: "힘드셨겠어요", note: "불확실" }];
    const passed = await judge(provider(), t);
    assert.equal(passed.analyzer.promptVersion, "rewrite-sentence-v3");
    assert.equal(passed.result.recommendation, "pass_suggested");
    const deferred = await judge(
      provider((o) => {
        o.checks[0].status = "unknown";
        return o;
      }),
      t,
    );
    assert.equal(deferred.result.recommendation, "undetermined");
  }
  let calls = 0;
  assert.equal(
    (
      await judge(
        async () => {
          calls++;
          throw new Error();
        },
        rewriteTranscripts("[판독불가]", "잘 읽히는 답장"),
      )
    ).result.recommendation,
    "undetermined",
  );
  assert.equal(calls, 0);
  const t = inputs();
  t[1].pages[0].uncertain = [{ quote: "무조건", note: "불확실" }];
  await assert.rejects(
    () =>
      judge(
        provider((o, p) => {
          o.checks[2].status = "needs_revision";
          o.checks[2].segmentIds = [
            p[1].segments.find((s: any) => s.text.includes("무조건")).segmentId,
          ];
          return o;
        }),
        t,
      ),
    /ANALYSIS_UNCERTAIN_EVIDENCE/,
  );
});
test("rewrite HTTP requires auth and two text fields, limits payload, exposes typed checks and never calls storage", async () => {
  const before = global.fetch;
  global.fetch = provider();
  const { app, doc } = await createApp(
    config({ REWRITE_MODE: "temporary", GEMINI_API_KEY: "synthetic" }),
    { logger: false },
  );
  await app.init();
  try {
    const api = request(app.getHttpServer()),
      url = "/v1/analysis/rewrite/test",
      key = config().keys.alpha;
    await api
      .post(url)
      .send({ originalText: "사연", replyText: "답장" })
      .expect(401);
    const res = await api
      .post(url)
      .set("X-API-Key", key)
      .send({ originalText: "사연", replyText: "답장" })
      .expect(200);
    assert.equal(res.body.persisted, false);
    assert.equal(res.body.testOnly, true);
    assert.equal(res.body.result.checks.length, 4);
    for (const body of [
      { replyText: "답장" },
      { originalText: "사연", replyText: " " },
      { originalText: "사연", replyText: "답장", replyId: "forbidden" },
    ])
      await api.post(url).set("X-API-Key", key).send(body).expect(400);
    await api
      .post(url)
      .set("X-API-Key", key)
      .send({ originalText: "x".repeat(10001), replyText: "y".repeat(10000) })
      .expect(413);
    await api
      .post(url)
      .set("X-API-Key", key)
      .send({ originalText: "x", replyText: "y".repeat(140000) })
      .expect(413);
    const schema = (doc.paths[url].post!.responses[200] as any).content[
      "application/json"
    ].schema;
    assert.ok(schema.properties.result.properties.checks);
  } finally {
    await app.close();
    global.fetch = before;
  }
  const { app: off } = await createApp(config(), { logger: false });
  await off.init();
  try {
    await request(off.getHttpServer())
      .post("/v1/analysis/rewrite/test")
      .set("X-API-Key", config().keys.alpha)
      .send({ originalText: "사연", replyText: "답장" })
      .expect(503);
  } finally {
    await off.close();
  }
});
test("rewrite shares the slot with other tests and releases after timeout and validation errors", async () => {
  const before = global.fetch;
  const gate = new AnalysisTestGate(),
    c = config({
      REWRITE_MODE: "temporary",
      RISK_MODE: "temporary",
      GEMINI_API_KEY: "synthetic",
      ANALYSIS_TIMEOUT_MS: "20",
    });
  const rewrite = new RewriteTestService(c, gate);
  const risk = new AnalysisTestService(c, {} as AnalysisService, gate);
  try {
    global.fetch = async () => new Promise(() => {});
    const pending = rewrite.run({ originalText: "사연", replyText: "답장" });
    await assert.rejects(
      () => risk.run("alpha", { text: "사연" }, "risk"),
      /ANALYSIS_BUSY/,
    );
    await assert.rejects(() => pending, /ANALYSIS_TIMEOUT/);
    global.fetch = provider((o) => ({ ...o, checks: [] }));
    await assert.rejects(() =>
      rewrite.run({ originalText: "사연", replyText: "답장" }),
    );
    global.fetch = provider();
    await rewrite.run({ originalText: "사연", replyText: "답장" });
  } finally {
    global.fetch = before;
  }
});
