import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import request from "supertest";
import { config, database, PgRepo, seed, MemoryStorage } from "./support";
import { PgAnalysisRepo, analyzer } from "./analysis-support";
import { createApp } from "../src/app";
import { AnalysisWorker } from "../src/modules/ai/analysis/analysis.worker";
import { AnalysisService } from "../src/modules/ai/analysis/analysis.service";
import {
  analyzerSpec,
  validateResult,
} from "../src/modules/ai/analysis/analyzers";
import {
  AnalyzerRegistry,
  AnalysisResult,
} from "../src/modules/ai/analysis/analysis.types";
import { MockOcrProvider } from "../src/modules/ai/ocr/providers/mock.provider";
import { ServiceError } from "../src/platform/common/service-error";
async function completed(
  repo: PgRepo,
  type = "incoming_letter",
  text = "테스트 편지입니다.",
) {
  const s = await seed(repo);
  await repo.db.query(
    "update ocr_jobs set document_type=$2,status='completed',completed_at=now() where id=$1",
    [s.id, type],
  );
  const result = await new MockOcrProvider().recognize(
    Buffer.alloc(0),
    s.records[0].id,
  );
  result.text = text;
  await repo.db.query(
    "update ocr_pages set status='completed',result=$2 where job_id=$1",
    [s.id, JSON.stringify(result)],
  );
  return s;
}
async function setup(
  registry: AnalyzerRegistry = {},
  more: Record<string, string> = {},
) {
  const db = await database(),
    c = config(more),
    ocr = new PgRepo(db, c),
    repo = new PgAnalysisRepo(db);
  const { app, doc } = await createApp(c, {
    repo: ocr,
    storage: new MemoryStorage(),
    analysisRepo: repo,
    analyzers: registry,
    logger: false,
  });
  await app.init();
  const key = c.keys.alpha;
  const post = (path: string, body: unknown, k = key) =>
    request(app.getHttpServer())
      .post("/v1/analysis/" + path)
      .set("X-API-Key", k)
      .send(body);
  const get = (id: string, k = key) =>
    request(app.getHttpServer())
      .get("/v1/analysis/jobs/" + id)
      .set("X-API-Key", k);
  return {
    db,
    c,
    ocr,
    repo,
    app,
    doc,
    post,
    get,
    close: async () => {
      await app.close();
      await db.close();
    },
  };
}
const noSignal = (): AnalysisResult => ({
  recommendation: "no_signal_detected",
  summary: "Synthetic",
  confidence: null,
  evidence: [],
});
const needed = (): AnalysisResult => ({
  recommendation: "reply_needed",
  summary: "Synthetic",
  confidence: null,
  evidence: [],
});

test("analysis HTTP: real SQL persistence, blocked guides, deduplication, independent kinds, validation and ownership", async () => {
  const h = await setup();
  try {
    const incoming = await completed(h.ocr),
      reply = await completed(h.ocr, "reply_letter");
    const body = { ocrJobId: incoming.id, resultVersion: 1 };
    await request(h.app.getHttpServer())
      .post("/v1/analysis/pre-reply")
      .send(body)
      .expect(401);
    await h.post("pre-reply", { ...body, extra: true }).expect(400);
    await h.post("pre-reply", { ...body, resultVersion: "1" }).expect(400);
    await h.post("pre-reply", { ...body, resultVersion: 2 }).expect(409);
    await h.post("pre-reply", { ...body, ocrJobId: reply.id }).expect(409);
    await h.post("pre-reply", body, h.c.keys.beta).expect(404);
    await h.post("pre-reply", { ...body, ocrJobId: randomUUID() }).expect(404);
    const malformed = await request(h.app.getHttpServer())
      .post("/v1/analysis/pre-reply")
      .set("X-API-Key", h.c.keys.alpha)
      .set("Content-Type", "application/json")
      .send("{bad")
      .expect(400);
    assert.equal(malformed.body.error, "INVALID_JSON");
    await h.post("pre-reply", { text: "x".repeat(17000) }).expect(413);
    const first = await h.post("pre-reply", body).expect(202);
    assert.equal(first.body.status, "blocked");
    assert.equal(first.body.reused, false);
    assert.deepEqual(Object.keys(first.body.analyses).sort(), [
      "replyNecessity",
      "risk",
    ]);
    for (const task of Object.values(first.body.analyses) as any[]) {
      assert.equal(task.status, "blocked");
      assert.equal(task.reasonCode, "GUIDELINE_NOT_CONFIGURED");
      assert.equal(task.result, null);
      assert.equal(task.attempts, 0);
    }
    const again = await h.post("pre-reply", body).expect(202);
    assert.equal(again.body.analysisJobId, first.body.analysisJobId);
    assert.equal(again.body.reused, true);
    const race = await Promise.all([
      h.post("pre-reply", body),
      h.post("pre-reply", body),
    ]);
    assert.ok(
      race.every((r) => r.body.analysisJobId === first.body.analysisJobId),
    );
    await h.get(first.body.analysisJobId, h.c.keys.beta).expect(404);
    const read = await h.get(first.body.analysisJobId).expect(200);
    assert.equal(read.body.isCurrent, true);
    const serialized = JSON.stringify(read.body);
    assert.ok(
      !serialized.includes("lease_token") &&
        !serialized.includes("original_path") &&
        !serialized.includes("principal"),
    );
    const post = await h
      .post("post-reply", {
        replyOcrJobId: reply.id,
        replyResultVersion: 1,
        originalOcrJobId: incoming.id,
        originalResultVersion: 1,
      })
      .expect(202);
    assert.deepEqual(Object.keys(post.body.analyses), ["rewrite"]);
    assert.equal(post.body.status, "blocked");
    await h.db.query("update ocr_jobs set result_version=2 where id=$1", [
      incoming.id,
    ]);
    assert.equal((await h.get(first.body.analysisJobId)).body.isCurrent, false);
    await h.db.query("update ocr_jobs set deleting=true where id=$1", [
      incoming.id,
    ]);
    await h.get(first.body.analysisJobId).expect(404);
    await h.db.query("delete from ocr_jobs where id=$1", [incoming.id]);
    assert.equal((await h.repo.tasks(first.body.analysisJobId)).length, 0);
    const denied = await h.db.query<{ allowed: boolean }>(
      "select has_function_privilege('anon','public.analysis_claim(integer,integer,integer)','execute') as allowed",
    );
    assert.equal(denied.rows[0].allowed, false);
    assert.ok(h.doc.paths["/v1/analysis/pre-reply"].post);
  } finally {
    await h.close();
  }
});

test("pre-reply tasks run concurrently, persist partial completion and retry only the failed task", async () => {
  let riskCalls = 0,
    necessityCalls = 0,
    entered = 0,
    release!: () => void;
  const barrier = new Promise<void>((resolve) => (release = resolve));
  const enter = async () => {
    if (++entered === 2) release();
    await barrier;
  };
  const h = await setup({
    risk: analyzer(async () => {
      riskCalls++;
      await enter();
      return noSignal();
    }),
    replyNecessity: analyzer(async () => {
      necessityCalls++;
      if (necessityCalls === 1) {
        await enter();
        throw new ServiceError("ANALYSIS_PROVIDER_TIMEOUT", true);
      }
      return needed();
    }),
  });
  try {
    const incoming = await completed(h.ocr);
    const first = await h
      .post("pre-reply", { ocrJobId: incoming.id, resultVersion: 1 })
      .expect(202);
    assert.equal(first.body.status, "queued");
    await h.app.get(AnalysisWorker).tick();
    let res = await h.get(first.body.analysisJobId);
    assert.equal(res.body.analyses.risk.status, "completed");
    assert.equal(res.body.analyses.replyNecessity.status, "queued");
    await h.db.query(
      "update analysis_tasks set available_at=now() where job_id=$1",
      [first.body.analysisJobId],
    );
    await h.app.get(AnalysisWorker).tick();
    res = await h.get(first.body.analysisJobId);
    assert.equal(res.body.status, "completed");
    assert.equal(riskCalls, 1);
    assert.equal(necessityCalls, 2);
    assert.equal(res.body.analyses.replyNecessity.attempts, 2);
    const reused = await h.post("pre-reply", {
      ocrJobId: incoming.id,
      resultVersion: 1,
    });
    await h.app.get(AnalysisWorker).tick();
    assert.equal(reused.body.reused, true);
    assert.equal(riskCalls, 1);
  } finally {
    await h.close();
  }
});

test("permanent failures are partial results, missing guide is independent, changed policies create new jobs", async () => {
  let calls = 0;
  const registry: AnalyzerRegistry = {
    risk: analyzer(async () => {
      calls++;
      throw new Error("PRIVATE_LETTER_AND_KEY");
    }),
    replyNecessity: analyzer(async () => needed()),
  };
  const h = await setup(registry);
  try {
    const s = await completed(h.ocr),
      body = { ocrJobId: s.id, resultVersion: 1 };
    const first = await h.post("pre-reply", body);
    await h.app.get(AnalysisWorker).tick();
    const res = await h.get(first.body.analysisJobId);
    assert.equal(res.body.status, "partial_completed");
    assert.equal(res.body.analyses.risk.errorCode, "ANALYSIS_INTERNAL_ERROR");
    assert.ok(!JSON.stringify(res.body).includes("PRIVATE"));
    await h.app.get(AnalysisWorker).tick();
    assert.equal(calls, 1);
    registry.risk = analyzer(async () => noSignal(), "test-guide-v2");
    const second = await h.post("pre-reply", body);
    assert.notEqual(second.body.analysisJobId, first.body.analysisJobId);
    delete registry.replyNecessity;
    const third = await h.post("pre-reply", body);
    await h.app.get(AnalysisWorker).tick();
    await h.app.get(AnalysisWorker).tick();
    const read = await h.get(third.body.analysisJobId);
    assert.equal(read.body.analyses.risk.status, "completed");
    assert.equal(
      read.body.analyses.replyNecessity.reasonCode,
      "GUIDELINE_NOT_CONFIGURED",
    );
  } finally {
    await h.close();
  }
});

test("rewrite validates source quotes and real clause IDs; unknown checks cannot pass", async () => {
  const spec = analyzerSpec(analyzer(async () => null))!;
  const pageId = randomUUID();
  const transcripts = [
    {
      ref: {
        role: "reply" as const,
        ocrJobId: randomUUID(),
        resultVersion: 1,
        contentHash: "test",
      },
      pages: [
        {
          pageId,
          position: 0,
          text: "가🙂나",
          quality: "needs_review",
          warnings: [],
          uncertain: [],
        },
      ],
    },
  ];
  const evidence = {
    source: "reply" as const,
    pageId,
    start: 1,
    end: 2,
    quote: "🙂",
    guidelineClauseId: "test-clause",
  };
  const output = {
    recommendation: "rewrite_review",
    summary: "Synthetic",
    confidence: null,
    evidence: [evidence],
    checks: [
      {
        criterionId: "test-clause",
        status: "needs_revision",
        evidence: [evidence],
      },
    ],
  };
  assert.equal(
    validateResult("rewrite", output, transcripts, spec).recommendation,
    "rewrite_review",
  );
  for (const bad of [
    { ...output, confidence: 0.9 },
    { ...output, evidence: [{ ...evidence, quote: "없는 문장" }] },
    {
      ...output,
      evidence: [{ ...evidence, guidelineClauseId: "invented-clause" }],
    },
    { ...output, recommendation: "pass_suggested" },
    { ...output, checks: [] },
  ])
    assert.throws(
      () => validateResult("rewrite", bad, transcripts, spec),
      ServiceError,
    );
});

test("version changes and unreadable text block execution without inventing results; general needs_review does not block", async () => {
  let calls = 0;
  const h = await setup({
    risk: analyzer(async () => {
      calls++;
      return noSignal();
    }),
  });
  try {
    const s = await completed(h.ocr);
    const first = await h.post("pre-reply", {
      ocrJobId: s.id,
      resultVersion: 1,
    });
    await h.db.query("update ocr_jobs set result_version=2 where id=$1", [
      s.id,
    ]);
    await h.app.get(AnalysisWorker).tick();
    assert.equal(
      (await h.get(first.body.analysisJobId)).body.analyses.risk.reasonCode,
      "INPUT_CHANGED",
    );
    assert.equal(calls, 0);
    const unreadable = await completed(h.ocr, "incoming_letter", "[판독불가]");
    const second = await h.post("pre-reply", {
      ocrJobId: unreadable.id,
      resultVersion: 1,
    });
    await h.app.get(AnalysisWorker).tick();
    assert.equal(
      (await h.get(second.body.analysisJobId)).body.analyses.risk.reasonCode,
      "INPUT_UNREADABLE",
    );
    assert.equal(calls, 0);
    const readable = await completed(h.ocr);
    const third = await h.post("pre-reply", {
      ocrJobId: readable.id,
      resultVersion: 1,
    });
    await h.app.get(AnalysisWorker).tick();
    assert.equal(calls, 1);
    assert.equal(
      (await h.get(third.body.analysisJobId)).body.analyses.risk.status,
      "completed",
    );
  } finally {
    await h.close();
  }
});

test("analysis lease fencing and exhausted task recovery preserve sibling results", async () => {
  const h = await setup({
    risk: analyzer(async () => noSignal()),
    replyNecessity: analyzer(async () => needed()),
  });
  try {
    const s = await completed(h.ocr),
      created = await h.post("pre-reply", { ocrJobId: s.id, resultVersion: 1 });
    const first = (await h.repo.claim(1, 120, 2))[0];
    await h.db.query(
      "update analysis_tasks set lease_until=now()-interval '1 second' where job_id=$1 and kind=$2",
      [first.job_id, first.kind],
    );
    const second = (await h.repo.claim(1, 120, 2))[0];
    assert.equal(second.kind, first.kind);
    assert.notEqual(second.lease_token, first.lease_token);
    assert.equal(
      await h.repo.save(first, "completed", needed(), null, false, 0, 2),
      false,
    );
    assert.equal(await h.repo.renew(first, 120), false);
    await h.db.query(
      "update analysis_tasks set lease_until=now()-interval '1 second' where job_id=$1 and kind=$2",
      [second.job_id, second.kind],
    );
    const others = await h.repo.claim(2, 120, 2);
    assert.equal(others.length, 1);
    await h.repo.save(others[0], "completed", noSignal(), null, false, 0, 2);
    const read = await h.get(created.body.analysisJobId);
    assert.equal(read.body.status, "partial_completed");
    assert.ok(
      Object.values(read.body.analyses).some(
        (t: any) => t.errorCode === "ANALYSIS_LEASE_EXHAUSTED",
      ),
    );
  } finally {
    await h.close();
  }
});

test("analysis timeout is bounded and tasks recover after process/DB restart", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ongi-analysis-"));
  const path = join(dir, "db");
  let db = await database(path);
  let repo = new PgAnalysisRepo(db),
    ocr = new PgRepo(db);
  try {
    const s = await completed(ocr),
      c = config({ ANALYSIS_TIMEOUT_MS: "20", ANALYSIS_MAX_ATTEMPTS: "1" });
    const registry = {
      risk: analyzer(
        async (_input, signal) =>
          new Promise((_resolve, reject) =>
            signal.addEventListener("abort", () =>
              reject(new ServiceError("ANALYSIS_TIMEOUT", true)),
            ),
          ),
      ),
    };
    let service = new AnalysisService(ocr, repo, registry);
    const created = await service.create("alpha", "pre_reply", {
      ocrJobId: s.id,
      resultVersion: 1,
    });
    await db.close();
    db = new PGlite(path);
    repo = new PgAnalysisRepo(db);
    ocr = new PgRepo(db);
    service = new AnalysisService(ocr, repo, registry);
    await new AnalysisWorker(c, repo, registry, service).tick();
    const read = await service.read(created.analysisJobId, "alpha");
    assert.equal(read.analyses.risk.errorCode, "ANALYSIS_TIMEOUT");
    assert.equal(read.analyses.risk.status, "failed");
    assert.equal(read.analyses.risk.attempts, 1);
  } finally {
    await db.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("post-reply worker uses both source versions and returns validated rewrite evidence", async () => {
  let calls = 0;
  const h = await setup({
    rewrite: analyzer(async ({ transcripts }) => {
      calls++;
      assert.deepEqual(
        transcripts.map((i) => i.ref.role),
        ["incoming", "reply"],
      );
      const reply = transcripts.find((i) => i.ref.role === "reply")!;
      const evidence = {
        source: "reply",
        pageId: reply.pages[0].pageId,
        start: 0,
        end: 2,
        quote: "답장",
        guidelineClauseId: "test-clause",
      };
      return {
        recommendation: "rewrite_review",
        summary: "Synthetic review",
        confidence: null,
        evidence: [evidence],
        checks: [
          {
            criterionId: "test-clause",
            status: "needs_revision",
            evidence: [evidence],
          },
        ],
      };
    }),
  });
  try {
    const incoming = await completed(h.ocr),
      reply = await completed(h.ocr, "reply_letter", "답장 테스트입니다.");
    const created = await h
      .post("post-reply", {
        replyOcrJobId: reply.id,
        replyResultVersion: 1,
        originalOcrJobId: incoming.id,
        originalResultVersion: 1,
      })
      .expect(202);
    await h.app.get(AnalysisWorker).tick();
    const read = await h.get(created.body.analysisJobId);
    assert.equal(read.body.status, "completed");
    assert.equal(
      read.body.analyses.rewrite.result.recommendation,
      "rewrite_review",
    );
    assert.equal(read.body.analyses.rewrite.result.confidence, null);
    assert.equal(calls, 1);
    const page = (await h.ocr.pages(reply.id))[0];
    await h.db.query(
      "update ocr_pages set result=jsonb_set(result,'{text}','\"수정된 답장\"') where id=$1",
      [page.id],
    );
    assert.equal(
      (await h.get(created.body.analysisJobId)).body.isCurrent,
      false,
    );
  } finally {
    await h.close();
  }
});

test("background analysis polling processes registered tasks; expired inputs and unready OCR are rejected", async () => {
  const h = await setup(
    { risk: analyzer(async () => noSignal()) },
    { WORKER_ENABLED: "true", ANALYSIS_WORKER_ENABLED: "true", POLL_MS: "100" },
  );
  try {
    await request(h.app.getHttpServer()).get("/health/ready").expect(200);
    const incoming = await completed(h.ocr),
      body = { ocrJobId: incoming.id, resultVersion: 1 };
    const created = await h.post("pre-reply", body).expect(202);
    const deadline = Date.now() + 4000;
    let read = await h.get(created.body.analysisJobId);
    while (
      read.body.analyses.risk.status !== "completed" &&
      Date.now() < deadline
    ) {
      await new Promise((r) => setTimeout(r, 30));
      read = await h.get(created.body.analysisJobId);
    }
    assert.equal(read.body.analyses.risk.status, "completed");
    await h.db.query(
      "update ocr_jobs set expires_at=now()-interval '1 second' where id=$1",
      [incoming.id],
    );
    await h.get(created.body.analysisJobId).expect(404);
    await h.post("pre-reply", body).expect(404);
    const pending = await seed(h.ocr);
    await h
      .post("pre-reply", { ocrJobId: pending.id, resultVersion: 1 })
      .expect(409);
  } finally {
    await h.close();
  }
});

test("stored pre-reply analysis auto-registers ongi-risk-v2 analyzer when RISK_MODE=temporary", async () => {
  const before = global.fetch;
  const db = await database();
  const c = config({
    RISK_MODE: "temporary",
    GEMINI_API_KEY: "synthetic",
    WORKER_ENABLED: "false",
    ANALYSIS_WORKER_ENABLED: "false",
  });
  const ocr = new PgRepo(db, c);
  const repo = new PgAnalysisRepo(db);
  const { app } = await createApp(c, {
    repo: ocr,
    storage: new MemoryStorage(),
    analysisRepo: repo,
    logger: false,
  });
  await app.init();
  global.fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    const segment = JSON.parse(body.contents[0].parts[0].text).pages[0]
      .segments[0];
    return Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: {
            parts: [
              {
                text: JSON.stringify({
                  checklist: {
                    suicidalThought: "none",
                    suicidalIntent: "none",
                    specificPlan: "none",
                    pastHistory: "none",
                    depressionHopelessness: "detected",
                    socialIsolation: "none",
                    mentalHealthProblem: "detected",
                    protectiveFactors: "limited",
                    harmToOthers: "none",
                  },
                  riskTier: "mental_health_review",
                  recommendation: "priority_review",
                  confidence: 89,
                  summary: "정신건강 증상 악화로 전문 상담 검토를 추천합니다.",
                  evidence: [
                    {
                      segmentId: segment.segmentId,
                      guidelineClauseId: "R7",
                      reason: "공황 증상 악화 및 직장 기능 저하 호소",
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
  try {
    const incoming = await completed(
      ocr,
      "incoming_letter",
      "공황장애로 직장 출근이 너무 무섭고 증상이 심해졌어요.",
    );
    const created = await request(app.getHttpServer())
      .post("/v1/analysis/pre-reply")
      .set("X-API-Key", c.keys.alpha)
      .send({ ocrJobId: incoming.id, resultVersion: 1 })
      .expect(202);
    assert.equal(created.body.analyses.risk.status, "queued");
    assert.equal(created.body.analyses.replyNecessity.status, "blocked");
    const worker = app.get(AnalysisWorker);
    await worker.tick();
    const read = await request(app.getHttpServer())
      .get("/v1/analysis/jobs/" + created.body.analysisJobId)
      .set("X-API-Key", c.keys.alpha)
      .expect(200);
    assert.equal(read.body.status, "partial_completed");
    assert.equal(read.body.analyses.risk.status, "completed");
    assert.equal(
      read.body.analyses.risk.result.recommendation,
      "priority_review",
    );
    assert.equal(
      read.body.analyses.risk.result.riskTier,
      "mental_health_review",
    );
    assert.equal(
      read.body.analyses.risk.result.checklist.mentalHealthProblem,
      "detected",
    );
    assert.equal(read.body.analyses.risk.result.confidence, 89);
    assert.equal(read.body.analyses.replyNecessity.status, "blocked");
  } finally {
    global.fetch = before;
    await app.close();
    await db.close();
  }
});
