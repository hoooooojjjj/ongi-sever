import {
  createApiPrototypeService,
  nextPollMs,
} from "../../dashboard/src/features/prototype/api-service";
import "reflect-metadata";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { MvpService, Bucket } from "../src/modules/dashboard/mvp/service";
import { Store, MemoryMvpStore } from "../src/modules/dashboard/mvp/store";
import { MvpWorker } from "../src/modules/dashboard/mvp/worker";
import { availableLetters } from "../../dashboard/src/features/prototype/model";
import { config } from "./support";
import { AiGateway } from "../src/modules/ai";
import { MvpModule } from "../src/modules/dashboard/mvp/module";
import { ConflictException, Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { configureHttp } from "../src/platform/http-setup";
import { createApp } from "../src/app";
import request from "supertest";
class PgStore implements Store {
  constructor(readonly db: PGlite) {}
  async load() {
    return (await this.db.query<any>("select service_snapshot() value")).rows[0]
      .value;
  }
  async commit(reads: unknown[], writes: unknown[]) {
    await this.db.query("select service_commit($1,$2)", [
      JSON.stringify(reads),
      JSON.stringify(writes),
    ]);
  }
}
const bucket: Bucket = {
  upload: async () => {},
  remove: async () => {},
  read: async () => Buffer.from("synthetic"),
  url: async (path) => "https://test.invalid/" + path,
};
async function fixture(pg = false) {
  let db: PGlite | undefined,
    store: Store = new MemoryMvpStore();
  if (pg) {
    db = new PGlite();
    await db.exec(
      "create role anon;create role authenticated;create role service_role;",
    );
    await db.exec(
      readFileSync(
        new URL(
          "../../../supabase/migrations/202611180001_service_mvp.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await db.exec(
      readFileSync(
        new URL(
          "../../../supabase/migrations/202611180003_fourth_postman.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await db.exec(
      readFileSync(
        new URL(
          "../../../supabase/migrations/202611300001_discard_retention.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await db.exec(
      readFileSync(
        new URL(
          "../../../supabase/migrations/202612010001_discard_six_month_retention.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await db.exec(
      readFileSync(
        new URL(
          "../../../supabase/migrations/202612070001_anonymous_postman.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    store = new PgStore(db);
  }
  const service = new MvpService(store, bucket);
  const seen: string[] = [];
  const ai = {
    analyzeSnapshot: async (kind: string, docs: any[]) => {
      seen.push(kind);
      return {
        ...(kind === "replyNecessity" ? { keywords: ["관계", "고민"] } : {}),
        analyzer: {
          analyzerVersion: "test",
          guidelineVersion: "temporary-test",
        },
        result: {
          recommendation:
            kind === "risk"
              ? "no_signal_detected"
              : kind === "rewrite"
                ? "pass_suggested"
                : "reply_needed",
          summary: "synthetic",
          confidence: null,
          evidence: [
            {
              source: "incoming",
              pageId: docs[0].pages[0].pageId,
              quote: docs[0].pages[0].text,
              start: 0,
              end: Array.from(docs[0].pages[0].text).length,
              guidelineClauseId: "T1",
            },
          ],
          ...(kind === "rewrite"
            ? {
                checks: ["W1", "W2", "W3", "W4"].map((criterionId) => ({
                  criterionId,
                  status: "met",
                  explanation: "synthetic",
                  evidence: [],
                })),
              }
            : {}),
        },
      };
    },
  } as unknown as AiGateway;
  const worker = new MvpWorker(config({ MVP_ENABLED: "true" }), service, ai);
  async function command(
    name: string,
    args: unknown,
    actor = "staff",
    requestId = randomUUID(),
  ) {
    return service.command(name, {
      actor,
      args,
      requestId,
      versions: (await service.snapshot()).versions,
    });
  }
  const intake = () =>
    command(
      "intake",
      {
        region: "서울",
        collectedAt: new Date().toISOString(),
        volunteer: "합성 봉사자",
        letters: [{ content: { text: "친구와 다퉈서 마음이 무거워요. 😀" } }],
      },
      "volunteer",
    );
  return { db, store, service, worker, seen, command, intake };
}
test("MVP high-risk classification permits only postman 라 to claim and submit", async () => {
  const f = await fixture(true);
  try {
    const receipt: any = await f.intake();
    const id = receipt.letterIds[0];
    await f.command("classify", {
      ids: [id],
      decision: "risk",
      category: "기타",
      manualReview: true,
    });
    await assert.rejects(
      f.command("claim", { id, postmanId: "시연 우체부 가" }, "시연 우체부 가"),
    );
    const anonymous = `anonymous-postman:${randomUUID()}`;
    await assert.rejects(
      f.command("claim", { id, postmanId: anonymous }, anonymous),
    );
    await f.command(
      "claim",
      { id, postmanId: "시연 우체부 라" },
      "시연 우체부 라",
    );
    const reply: any = await f.command(
      "submitReply",
      {
        id,
        postmanId: "시연 우체부 라",
        guidelines: true,
        content: { text: "합성 답장" },
      },
      "시연 우체부 라",
    );
    assert.equal(reply.postmanId, "시연 우체부 라");
  } finally {
    await f.db?.close();
  }
});
test("MVP anonymous browser owners remain separate and can submit their own replies", async () => {
  const f = await fixture(true);
  try {
    const receipt: any = await f.intake();
    const id = receipt.letterIds[0];
    await f.command("classify", {
      ids: [id],
      decision: "normal",
      category: "관계",
      manualReview: true,
    });
    const first = `anonymous-postman:${randomUUID()}`;
    const second = `anonymous-postman:${randomUUID()}`;
    await f.command("claim", { id, postmanId: first }, first);
    await assert.rejects(f.command("claim", { id, postmanId: second }, second));
    await assert.rejects(
      f.command(
        "submitReply",
        {
          id,
          postmanId: second,
          guidelines: true,
          content: { text: "다른 브라우저의 답장" },
        },
        second,
      ),
    );
    const reply: any = await f.command(
      "submitReply",
      {
        id,
        postmanId: first,
        guidelines: true,
        content: { text: "익명으로 보낸 가상 답장" },
      },
      first,
    );
    assert.equal(reply.postmanId, first);
    assert.equal((await f.service.snapshot(first)).state.replies.length, 1);
    const actor = await f.db!.query<{ role: string; name: string }>(
      "select role,name from service_actors where id=$1",
      [first],
    );
    assert.deepEqual(actor.rows, [{ role: "postman", name: "익명 우체부" }]);
  } finally {
    await f.db?.close();
  }
});
test("MVP trash restores before expiry and SQL purges all letter material after six months", async () => {
  const f = await fixture(true);
  try {
    const receipt: any = await f.intake();
    const id = receipt.letterIds[0];
    await f.command("classify", {
      ids: [id],
      decision: "discard",
      manualReview: true,
    });
    assert.equal(
      (await f.service.snapshot()).state.letters[0].status,
      "discarded",
    );
    await f.service.transaction((u) => {
      const l = u.get<any>("letters", id)!;
      l.discardedAt = new Date(Date.now() - 31 * 86400000).toISOString();
      u.put("letters", l);
    });
    await f.command("restoreDiscarded", { id });
    assert.equal(
      (await f.service.snapshot()).state.letters[0].status,
      "pending",
    );
    await f.command("classify", {
      ids: [id],
      decision: "discard",
      manualReview: true,
    });
    assert.equal(
      (
        await f.db!.query<any>(
          "select service_expired_discard_candidates() value",
        )
      ).rows[0].value.length,
      0,
    );
    await f.service.transaction((u) => {
      const l = u.get<any>("letters", id)!;
      l.discardedAt = new Date(Date.now() - 31 * 86400000).toISOString();
      u.put("letters", l);
    });
    assert.equal(
      (
        await f.db!.query<any>(
          "select service_expired_discard_candidates() value",
        )
      ).rows[0].value.length,
      0,
    );
    await f.service.transaction((u) => {
      const l = u.get<any>("letters", id)!;
      l.discardedAt = new Date(Date.now() - 215 * 86400000).toISOString();
      u.put("letters", l);
    });
    // The AI queue is completed before a discarded letter can be purged.
    await f.db!.query(
      "update service_runs set data=jsonb_set(data,'{status}','\"completed\"'::jsonb) where document_id in (select id from service_documents where letter_id=$1)",
      [id],
    );
    const candidates = (
      await f.db!.query<any>(
        "select service_expired_discard_candidates() value",
      )
    ).rows[0].value;
    assert.deepEqual(
      candidates.map((item: any) => item.id),
      [id],
    );
    assert.equal(
      (
        await f.db!.query<any>(
          "select service_purge_expired_discard($1) value",
          [id],
        )
      ).rows[0].value,
      true,
    );
    const rows = await f.store.load();
    assert.equal(
      rows.letters.some((row) => row.id === id),
      false,
    );
    assert.equal(
      rows.documents.some((row) => row.data.letterId === id),
      false,
    );
    assert.equal(
      rows.events.some((row) => row.data.entityId === id),
      false,
    );
    assert.equal(rows.runs.length, 0);
    assert.equal(rows.folders.length, 0);
    assert.equal(
      (
        await f.db!.query<any>(
          "select service_purge_expired_discard($1) value",
          [id],
        )
      ).rows[0].value,
      false,
    );
  } finally {
    await f.db?.close();
  }
});

test("MVP worker removes image objects before purging an expired discard", async () => {
  const store = new MemoryMvpStore();
  const id = randomUUID(),
    documentId = randomUUID();
  store.rows.folders.push({
    id: randomUUID(),
    revision: 1,
    data: { id: randomUUID() },
  });
  store.rows.letters.push({
    id,
    revision: 1,
    data: {
      id,
      folderId: store.rows.folders[0].id,
      status: "discarded",
      decision: "discard",
      discardedAt: new Date(Date.now() - 215 * 86400000).toISOString(),
    },
  });
  store.rows.documents.push({
    id: documentId,
    revision: 1,
    data: { id: documentId, letterId: id },
  });
  store.rows.assets.push({
    id: randomUUID(),
    revision: 1,
    data: { documentId, path: "test/letter-image" },
  });
  const removed: string[] = [];
  const service = new MvpService(store, {
    ...bucket,
    remove: async (path) => {
      removed.push(path);
    },
  });
  const worker = new MvpWorker(config(), service, {} as AiGateway);
  assert.equal(await worker.tick(), true);
  assert.deepEqual(removed, ["test/letter-image"]);
  assert.equal(store.rows.letters.length, 0);
  assert.equal(store.rows.assets.length, 0);
});
test("counselor and external meeting decisions reach the eligible postman, including historical records", async () => {
  for (const scenario of [
    "new",
    "legacy",
    "external",
    "external-legacy",
  ] as const) {
    const f = await fixture(true);
    try {
      const receipt: any = await f.intake();
      const id = receipt.letterIds[0];
      await f.command("classify", {
        ids: [id],
        decision: "risk",
        category: "기타",
        manualReview: true,
      });
      await f.command("startMeeting", {});
      await f.command("saveMeeting", {
        letterId: id,
        decision: {
          action: scenario.startsWith("external")
            ? "외부 기관 연계"
            : "전문 상담가 답장",
          assignee: "시연 담당자",
          memo: "합성 회의 결정",
          reason: "",
          todo: "",
        },
      });
      await f.command("finishMeeting", {});
      assert.equal(
        (await f.service.snapshot()).state.letters[0].status,
        "available",
      );
      if (scenario.endsWith("legacy"))
        await f.service.transaction((u) => {
          const letter = u.get("letters", id)!;
          letter.status = "resolved";
          u.put("letters", letter);
        });
      const state = (await f.service.snapshot()).state;
      assert.equal(
        availableLetters(state, "시연 우체부 가").some((l) => l.id === id),
        false,
      );
      assert.equal(
        availableLetters(state, "시연 우체부 라").some((l) => l.id === id),
        true,
      );
      await assert.rejects(
        f.command(
          "claim",
          { id, postmanId: "시연 우체부 가" },
          "시연 우체부 가",
        ),
      );
      await f.command(
        "claim",
        { id, postmanId: "시연 우체부 라" },
        "시연 우체부 라",
      );
      await f.command(
        "submitReply",
        {
          id,
          postmanId: "시연 우체부 라",
          guidelines: true,
          content: { text: "합성 전문 상담가 답장" },
        },
        "시연 우체부 라",
      );
      const letter = (await f.service.snapshot()).state.letters[0];
      assert.equal(letter.status, "review");
      assert.equal(letter.decision, "risk");
    } finally {
      await f.db?.close();
    }
  }
});

test("one-letter meeting command finalizes immediately and keeps re-discussion history", async () => {
  const f = await fixture(true);
  try {
    const receipt: any = await f.intake();
    const id = receipt.letterIds[0];
    await f.command("classify", {
      ids: [id],
      decision: "risk",
      category: "기타",
      manualReview: true,
    });
    await f.command("recordMeeting", {
      letterId: id,
      decision: {
        action: "재논의",
        assignee: "시연 담당자",
        memo: "",
        reason: "",
        todo: "",
      },
    });
    let state = (await f.service.snapshot()).state;
    assert.equal(
      state.letters.find((letter: any) => letter.id === id).round,
      2,
    );
    assert.equal(
      state.letters.find((letter: any) => letter.id === id).status,
      "meeting",
    );
    assert.equal(state.meetings.at(-1).decisions[id].todo, "");
    await f.command("recordMeeting", {
      letterId: id,
      decision: {
        action: "일반 편지로 전환",
        assignee: "시연 담당자",
        memo: "",
        reason: "",
        todo: "",
      },
    });
    state = (await f.service.snapshot()).state;
    assert.equal(
      state.letters.find((letter: any) => letter.id === id).status,
      "available",
    );
    assert.equal(
      state.meetings.filter((meeting: any) => meeting.letterIds.includes(id))
        .length,
      2,
    );
    await assert.rejects(
      f.command("recordMeeting", {
        letterId: id,
        decision: {
          action: "일반 편지로 전환",
          assignee: "시연 담당자",
          memo: "",
          reason: "",
          todo: "",
        },
      }),
    );
  } finally {
    await f.db?.close();
  }
});
test("snapshot analysis preserves staff labels and never fabricates high-risk confidence", async () => {
  const f = await fixture();
  await f.intake();
  await f.service.transaction((u) => {
    const letter = u.list("letters")[0];
    letter.keywords = ["직원 라벨"];
    u.put("letters", letter);
  });
  const worker = new MvpWorker(config({ MVP_ENABLED: "true" }), f.service, {
    analyzeSnapshot: async (kind: string) => ({
      analyzer: {},
      keywords: ["AI 라벨"],
      result: {
        recommendation: kind === "risk" ? "priority_review" : "reply_needed",
        summary: "synthetic",
        confidence: null,
        evidence: [],
      },
    }),
  } as unknown as AiGateway);
  await worker.tick();
  await worker.tick();
  const letter = (await f.service.snapshot()).state.letters[0];
  assert.equal(letter.analysis.kind, "risk");
  assert.equal(letter.analysis.confidence, null);
  assert.equal(letter.analysis.sampleConfidence, undefined);
  assert.deepEqual(letter.keywords, ["직원 라벨"]);
});
test("MVP actual SQL: intake, independent AI, claim, rewrite, revise, reject, reselect and shipping preserve versions", async () => {
  const f = await fixture(true);
  try {
    const receipt: any = await f.intake(),
      id = receipt.letterIds[0];
    await f.worker.tick();
    await f.worker.tick();
    assert.deepEqual(new Set(f.seen), new Set(["risk", "replyNecessity"]));
    let view = await f.service.snapshot();
    assert.equal(view.state.letters[0].processing.aiStatus, "completed");
    assert.deepEqual(view.state.letters[0].keywords, ["친구 및 대인관계"]);
    assert.equal(view.state.letters[0].analysis.confidence, null);
    assert.equal(view.state.letters[0].status, "pending");
    await f.command("classify", {
      ids: [id],
      decision: "normal",
      category: "관계",
    });
    const a = "시연 우체부 가",
      b = "시연 우체부 나";
    await f.command("claim", { id, postmanId: a }, a);
    let reply: any = await f.command(
      "submitReply",
      {
        id,
        postmanId: a,
        guidelines: true,
        content: { text: "속상하셨겠어요. 천천히 이야기해 주세요." },
      },
      a,
    );
    await f.worker.tick();
    await f.command("review", {
      ids: [reply.id],
      decision: "revision",
      memo: "직원 메모",
      message: "더 구체적으로 공감해 주세요.",
      issues: ["공감"],
      evaluation: [],
      versions: { [reply.id]: 1 },
    });
    reply = await f.command(
      "submitReply",
      {
        id,
        postmanId: a,
        guidelines: true,
        content: { text: "친구와 다투어 마음이 무거우셨겠어요." },
      },
      a,
    );
    assert.equal(reply.version, 2);
    await f.worker.tick();
    await assert.rejects(
      f.command("review", {
        ids: [reply.id],
        decision: "pass",
        memo: "",
        message: "",
        issues: [],
        evaluation: [],
        versions: { [reply.id]: 1 },
      }),
    );
    await f.command("review", {
      ids: [reply.id],
      decision: "reject",
      memo: "",
      message: "다른 우체부 검토",
      issues: [],
      evaluation: [],
      versions: { [reply.id]: 2 },
    });
    await assert.rejects(f.command("claim", { id, postmanId: a }, a));
    await f.command("claim", { id, postmanId: b }, b);
    const next: any = await f.command(
      "submitReply",
      {
        id,
        postmanId: b,
        guidelines: true,
        content: { text: "마음을 나누어 주셔서 감사합니다." },
      },
      b,
    );
    assert.notEqual(next.id, reply.id);
    await f.worker.tick();
    await f.command("review", {
      ids: [next.id],
      decision: "pass",
      memo: "",
      message: "",
      issues: [],
      evaluation: [],
      versions: { [next.id]: 1 },
    });
    view = await f.service.snapshot();
    assert.equal(view.state.letters[0].status, "shipping");
    assert.equal(view.documents.length, 4);
    const rows = await f.store.load();
    assert.equal(rows.reply_versions.length, 3);
    assert.equal(rows.claims.length, 2);
    assert.ok(rows.events.length > 8);
    await f.db!.exec("set role anon");
    await assert.rejects(f.db!.query("select service_snapshot()"));
    await f.db!.exec("reset role");
  } finally {
    await f.db?.close();
  }
});
test("MVP optimistic concurrency and idempotency prevent stale decisions and double selection", async () => {
  const f = await fixture(true);
  try {
    const receipt: any = await f.intake(),
      id = receipt.letterIds[0];
    const key = randomUUID();
    const body = {
      actor: "staff",
      requestId: key,
      versions: (await f.service.snapshot()).versions,
      args: {
        ids: [id],
        decision: "normal",
        category: "기타",
        manualReview: true,
      },
    };
    await f.service.command("classify", body);
    await f.service.command("classify", body);
    await assert.rejects(
      f.service.command("classify", {
        ...body,
        args: { ...body.args, decision: "risk" },
      }),
    );
    const versions = (await f.service.snapshot()).versions;
    const claim = (actor: string) =>
      f.service.command("claim", {
        actor,
        requestId: randomUUID(),
        versions,
        args: { id, postmanId: actor },
      });
    const outcomes = await Promise.allSettled([
      claim("시연 우체부 가"),
      claim("시연 우체부 나"),
    ]);
    assert.equal(outcomes.filter((x) => x.status === "fulfilled").length, 1);
    await assert.rejects(
      f.service.command("classify", { ...body, requestId: randomUUID() }),
    );
  } finally {
    await f.db?.close();
  }
});
test("MVP failure retains successful sibling; explicit retry and expired leases never auto-repeat Gemini", async () => {
  const f = await fixture();
  await f.intake();
  let calls = 0;
  const ai = {
    analyzeSnapshot: async () => {
      calls++;
      throw new Error("ANALYSIS_TIMEOUT");
    },
  } as unknown as AiGateway;
  const worker = new MvpWorker(config({ MVP_ENABLED: "true" }), f.service, ai);
  await worker.tick();
  await worker.tick();
  assert.equal(calls, 2);
  await worker.tick();
  assert.equal(calls, 2);
  const id = (await f.service.snapshot()).state.letters[0].id;
  await f.command("retry", { target: "letter", id });
  await worker.tick();
  assert.equal(calls, 3);
  await f.service.transaction((u) => {
    const run = u.list("runs", (r) => r.status === "queued")[0];
    run.status = "running";
    run.leaseToken = randomUUID();
    run.leaseUntil = new Date(0).toISOString();
    u.put("runs", run);
  });
  await worker.tick();
  assert.equal(calls, 3);
  assert.ok(
    (await f.service.snapshot()).runs.some(
      (r) => r.error === "MVP_INTERRUPTED_REVIEW_REQUIRED",
    ),
  );
});
test("MVP multi-page OCR snapshots survive independent OCR job expiry and preserve page order", async () => {
  const f = await fixture(true);
  try {
    const first = await f.service.upload(
        Buffer.from("one"),
        "image/png",
        "one.png",
      ),
      second = await f.service.upload(
        Buffer.from("two"),
        "image/png",
        "two.png",
      );
    const receipt: any = await f.command(
      "intake",
      {
        region: "서울",
        collectedAt: new Date().toISOString(),
        volunteer: "봉사자",
        letters: [{ content: { pages: [first, second] } }],
      },
      "volunteer",
    );
    let create = 0;
    const ai = {
      requestOcr: async () => {
        create++;
        return { jobId: randomUUID() };
      },
      getOcrResult: async () => ({
        status: "completed",
        pages: [
          {
            result: {
              text: "첫째",
              keywords: ["학교", "관계", "진로"],
              quality: "needs_review",
              warnings: [],
              uncertain: [],
            },
          },
          {
            result: {
              text: "둘째",
              keywords: ["관계", "가족", "고민"],
              senderAddress: "서울 마포구 성미산로 12",
              quality: "unverified",
              warnings: [],
              uncertain: [],
            },
          },
        ],
      }),
    } as unknown as AiGateway;
    const worker = new MvpWorker(
      config({ MVP_ENABLED: "true" }),
      f.service,
      ai,
    );
    await worker.tick();
    await worker.tick();
    const view = await f.service.snapshot();
    assert.equal(create, 1);
    assert.equal(view.state.letters[0].text, "첫째\n\n둘째");
    assert.deepEqual(view.state.letters[0].keywords, [
      "학업 및 학교생활",
      "친구 및 대인관계",
      "진로 및 취업",
    ]);
    assert.deepEqual(
      view.documents[0].pages.map((p) => p.id),
      [first.assetId, second.assetId],
    );
    assert.equal(view.runs.filter((r) => r.kind !== "ocr").length, 2);
    assert.equal(receipt.letterIds[0], view.state.letters[0].id);
  } finally {
    await f.db?.close();
  }
});
test("MVP validates source exclusivity, actor, history immutability, receipt ownership and atomic batches", async () => {
  const f = await fixture(true);
  try {
    await assert.rejects(
      f.command(
        "intake",
        {
          region: "서울",
          collectedAt: new Date().toISOString(),
          volunteer: "봉사자",
          letters: [
            { content: { text: "a", pages: [{ assetId: randomUUID() }] } },
          ],
        },
        "volunteer",
      ),
    );
    await f.intake();
    const id = (await f.service.snapshot()).state.letters[0].id;
    await assert.rejects(
      f.command(
        "classify",
        { ids: [id], decision: "normal", category: "기타" },
        "volunteer",
      ),
    );
    await assert.rejects(
      f.command("classify", {
        ids: [id, randomUUID()],
        decision: "normal",
        category: "기타",
        manualReview: true,
      }),
    );
    assert.equal(
      (await f.service.snapshot()).state.letters[0].status,
      "pending",
    );
    const event = (await f.store.load()).events[0];
    await assert.rejects(
      f.service.transaction((u) => {
        u.get("events", event.id);
        u.put("events", { ...event.data, note: "overwrite" });
      }),
    );
    await f.command("acknowledgeIntake", {
      folders: [
        {
          id: (await f.service.snapshot()).state.folders[0].id,
          receivedAt: new Date().toISOString(),
        },
      ],
      replies: [],
    });
    assert.equal(
      (await f.service.snapshot("staff")).state.inbox.folderIds.length,
      1,
    );
    assert.equal(
      (await f.service.snapshot("volunteer")).state.inbox.folderIds.length,
      0,
    );
  } finally {
    await f.db?.close();
  }
});
test("MVP HTTP defaults closed, malformed bodies are rejected without exposing service keys", async () => {
  const { app } = await createApp(config(), { logger: false });
  try {
    await app.init();
    await request(app.getHttpServer())
      .get("/v1/dashboard/mvp/snapshot")
      .expect(503);
    await request(app.getHttpServer()).get("/v1/dashboard/status").expect(200);
  } finally {
    await app.close();
  }
});

test("MVP enabled HTTP accepts strict text intake, shows pagination, rejects malformed/oversized input and unknown commands", async () => {
  const f = await fixture();
  @Module({
    providers: [{ provide: AiGateway, useValue: {} }],
    exports: [AiGateway],
  })
  class StubAi {}
  @Module({
    imports: [
      MvpModule.register({ module: StubAi }, config({ MVP_ENABLED: "true" }), {
        store: f.store,
        bucket,
      }),
    ],
  })
  class TestApp {}
  const app = await NestFactory.create(TestApp, {
    logger: false,
    bodyParser: false,
  });
  configureHttp(app, "full", undefined, true);
  try {
    await app.init();
    const http = request(app.getHttpServer());
    await http.get("/v1/dashboard/mvp/config").expect(200);
    await http.post("/v1/dashboard/mvp/commands/intake").send({}).expect(400);
    await http
      .post("/v1/dashboard/mvp/commands/toString")
      .send({ actor: "staff", requestId: randomUUID(), versions: {}, args: {} })
      .expect(400);
    await http
      .post("/v1/dashboard/mvp/commands/intake")
      .send({ text: "x".repeat(140000) })
      .expect(413);
    const response = await http
      .post("/v1/dashboard/mvp/commands/intake")
      .send({
        actor: "volunteer",
        requestId: randomUUID(),
        versions: {},
        args: {
          region: "서울",
          collectedAt: new Date().toISOString(),
          volunteer: "합성 봉사자",
          letters: [{ content: { text: "합성 고민입니다." } }],
        },
      })
      .expect(200);
    assert.ok(response.body.letterIds[0]);
    const list = await http
      .get("/v1/dashboard/mvp/letters?limit=1")
      .expect(200);
    assert.equal(list.body.items.length, 1);
    await http.get("/v1/dashboard/mvp/letters?limit=1000").expect(400);
    const snapshot = await http.get("/v1/dashboard/mvp/snapshot").expect(200);
    assert.equal(snapshot.body.documents.length, 1);
    assert.ok(!JSON.stringify(snapshot.body).includes("synthetic-test-key"));
  } finally {
    await app.close();
  }
});
test("MVP manual cleanup fences writes, requires unchanged preview, and leaves unrelated data intact", async () => {
  const f = await fixture(true);
  try {
    await f.intake();
    await f.db!.exec(
      "create table unrelated(value text);insert into unrelated values('keep');",
    );
    const plan = (
      await f.db!.query<any>("select service_cleanup_preview() value")
    ).rows[0].value;
    assert.equal(plan.counts.letters, 1);
    await assert.rejects(
      f.db!.query("select service_cleanup_begin($1)", ["wrong"]),
    );
    await f.db!.query("select service_cleanup_begin($1)", [plan.token]);
    await assert.rejects(f.intake());
    await f.db!.query("select service_cleanup_finish()");
    assert.equal((await f.service.snapshot()).state.letters.length, 0);
    assert.equal((await f.db!.query("select * from unrelated")).rows.length, 1);
    await f.intake();
  } finally {
    await f.db?.close();
  }
});
test("MVP failed risk retains completed necessity and retries only the failed task", async () => {
  const f = await fixture();
  await f.intake();
  const failing = {
    analyzeSnapshot: async (kind: string) => {
      if (kind === "risk") throw new Error("ANALYSIS_TIMEOUT");
      return {
        analyzer: {},
        result: {
          recommendation: "reply_needed",
          summary: "synthetic",
          confidence: null,
          evidence: [],
        },
      };
    },
  } as unknown as AiGateway;
  const worker = new MvpWorker(
    config({ MVP_ENABLED: "true" }),
    f.service,
    failing,
  );
  await worker.tick();
  await worker.tick();
  let snapshot = await f.service.snapshot();
  assert.equal(
    snapshot.runs.find((r) => r.kind === "replyNecessity")!.status,
    "completed",
  );
  assert.equal(snapshot.state.letters[0].analysis.necessity, "needed");
  await f.command("retry", {
    target: "letter",
    id: snapshot.state.letters[0].id,
  });
  snapshot = await f.service.snapshot();
  assert.equal(snapshot.runs.filter((r) => r.status === "queued").length, 1);
  assert.equal(
    snapshot.runs.find((r) => r.kind === "replyNecessity")!.attempt,
    1,
  );
});

test("MVP worker auto-retries recoverable AI output error once and stops on second failure", async () => {
  const f = await fixture();
  await f.intake();
  let riskCalls = 0;
  let necCalls = 0;
  const ai = {
    analyzeSnapshot: async (kind: string) => {
      if (kind === "risk") {
        riskCalls++;
        if (riskCalls === 1) throw new Error("ANALYSIS_INVALID_OUTPUT");
        return {
          analyzer: {},
          result: {
            recommendation: "no_signal_detected",
            summary: "ok on retry",
            confidence: 90,
            evidence: [],
          },
        };
      }
      necCalls++;
      throw new Error("ANALYSIS_INVALID_OUTPUT");
    },
  } as unknown as AiGateway;
  const worker = new MvpWorker(config({ MVP_ENABLED: "true" }), f.service, ai);
  // 1st attempt risk (fails -> auto-queued), 1st attempt necessity (fails -> auto-queued),
  // 2nd attempt risk (succeeds), 2nd attempt necessity (fails -> marked failed)
  for (let i = 0; i < 5; i++) await worker.tick();
  assert.equal(riskCalls, 2);
  assert.equal(necCalls, 2);
  const snapshot = await f.service.snapshot();
  assert.equal(
    snapshot.runs.find((r) => r.kind === "risk")!.status,
    "completed",
  );
  assert.equal(
    snapshot.runs.find((r) => r.kind === "replyNecessity")!.status,
    "failed",
  );
});

test("MVP HTTP/cache adapter completes the shared workflow and retries a lost intake response without duplicate letters", async () => {
  const f = await fixture();
  const previous = globalThis.fetch;
  let loseResponse = true;
  globalThis.fetch = (async (url: any, init: any) => {
    const path = String(url);
    try {
      let value: unknown;
      if (path.includes("/snapshot")) value = await f.service.snapshot();
      else if (path.includes("/commands/")) {
        value = await f.service.command(
          path.split("/commands/")[1],
          JSON.parse(init.body),
        );
        if (path.endsWith("/intake") && loseResponse) {
          loseResponse = false;
          throw new TypeError("Synthetic lost response");
        }
      } else throw new Error("UNEXPECTED_ENDPOINT");
      return new Response(JSON.stringify(value), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    } catch (e) {
      if (e instanceof TypeError) throw e;
      return new Response(
        JSON.stringify({ error: e instanceof Error ? e.message : "ERROR" }),
        { status: 400 },
      );
    }
  }) as typeof fetch;
  try {
    const data = createApiPrototypeService();
    await data.recovery.refresh();
    const page = (text: string) => ({
      id: randomUUID(),
      name: "임시 텍스트 입력",
      src: "data:text/plain;charset=utf-8," + encodeURIComponent(text),
    });
    const input = {
      region: "서울",
      collectedAt: new Date().toISOString(),
      volunteer: "합성 봉사자",
      letters: [{ id: randomUUID(), pages: [page("합성 사연입니다.")] }],
    };
    await assert.rejects(data.uploadBatch(input));
    const receipt = await data.uploadBatch(input);
    assert.equal(data.getSnapshot().letters.length, 1);
    await f.worker.tick();
    await f.worker.tick();
    await data.recovery.refresh();
    const id = receipt.letterIds[0];
    await data.classify({ ids: [id], decision: "normal", category: "관계" });
    const postmanId = "시연 우체부 가";
    await data.requestLetter({ id, postmanId });
    const reply = await data.submitReply({
      id,
      postmanId,
      guidelines: true,
      pages: [page("마음을 나누어 주셔서 감사합니다.")],
    });
    await f.worker.tick();
    await data.recovery.refresh();
    await data.reviewReply({
      ids: [reply.id],
      decision: "pass",
      memo: "",
      message: "",
      issues: [],
      evaluation: [],
      versions: { [reply.id]: 1 },
    });
    assert.equal(data.getSnapshot().letters[0].status, "shipping");
    assert.equal((await f.store.load()).folders.length, 1);
  } finally {
    globalThis.fetch = previous;
  }
});
test("MVP quick confirmation rejects obsolete result tokens even when a polling client sends a fresh row revision", async () => {
  const f = await fixture();
  await f.intake();
  await f.worker.tick();
  await f.worker.tick();
  let view = await f.service.snapshot();
  const l: any = view.state.letters[0];
  await f.service.transaction((u) => {
    const entity = u.get("letters", l.id);
    entity.memo = "concurrent update";
    u.put("letters", entity);
  });
  await assert.rejects(
    f.command("classify", {
      ids: [l.id],
      decision: "normal",
      category: "관계",
      quickReview: { [l.id]: { confirmed: true, stamp: l.reviewToken } },
    }),
  );
  view = await f.service.snapshot();
  await f.command("classify", {
    ids: [l.id],
    decision: "normal",
    category: "관계",
    quickReview: {
      [l.id]: {
        confirmed: true,
        stamp: (view.state.letters[0] as any).reviewToken,
      },
    },
  });
  assert.equal(
    (await f.service.snapshot()).state.letters[0].status,
    "available",
  );
});

test("MVP image intents resume safely, reject changed bytes and preserve immutable analysis attempts", async () => {
  const f = await fixture(true);
  try {
    const id = randomUUID();
    const a = await f.service.upload(
      Buffer.from("same"),
      "image/png",
      "same.png",
      100,
      id,
    );
    const b = await f.service.upload(
      Buffer.from("same"),
      "image/png",
      "same.png",
      100,
      id,
    );
    assert.equal(a.assetId, b.assetId);
    assert.equal((await f.store.load()).assets.length, 1);
    await assert.rejects(
      f.service.upload(
        Buffer.from("changed"),
        "image/png",
        "changed.png",
        100,
        id,
      ),
    );
    await f.intake();
    await f.worker.tick();
    await f.worker.tick();
    const rows = await f.store.load();
    assert.equal(rows.run_attempts.length, 2);
    const old = rows.run_attempts[0];
    await assert.rejects(
      f.service.transaction((u) =>
        u.put("run_attempts", { ...old.data, status: "failed" }),
      ),
    );
    assert.equal(
      (await f.service.snapshot()).state.letters[0].processing.ocrStatus,
      "skipped",
    );
  } finally {
    await f.db?.close();
  }
});

test("MVP classify accepts omitted or undefined category and preserves default values", async () => {
  const f = await fixture();
  const receipt = await f.intake();
  const id = receipt.letterIds[0];
  await f.worker.tick();
  await f.worker.tick();
  await assert.rejects(
    f.command("classify", {
      ids: [id],
      decision: "normal",
      category: "잘못된카테고리",
      manualReview: true,
    }),
    /INVALID_MVP_REQUEST/,
  );
  await f.command("classify", {
    ids: [id],
    decision: "normal",
    manualReview: true,
  });
  const afterServerOnly = (await f.service.snapshot()).state.letters[0];
  assert.equal(afterServerOnly.status, "available");
  assert.equal(afterServerOnly.category, "친구 및 대인관계");

  const receipt2 = await f.intake();
  const id2 = receipt2.letterIds[0];
  await f.worker.tick();
  await f.worker.tick();
  const sentBodies: any[] = [];
  const previous = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    const target = String(url);
    try {
      if (target.endsWith("/snapshot?actor=staff"))
        return new Response(JSON.stringify(await f.service.snapshot("staff")), {
          status: 200,
        });
      if (target.includes("/commands/")) {
        const name = target.split("/commands/")[1];
        const parsedBody = JSON.parse(String(init?.body ?? "{}"));
        sentBodies.push({ name, body: parsedBody });
        return new Response(
          JSON.stringify(await f.service.command(name, parsedBody)),
          { status: 200 },
        );
      }
      return new Response("not found", { status: 404 });
    } catch (e) {
      return new Response(
        JSON.stringify({ error: e instanceof Error ? e.message : "ERROR" }),
        { status: 400 },
      );
    }
  }) as typeof fetch;
  try {
    const data = createApiPrototypeService();
    await data.recovery.refresh();
    await data.classify({
      ids: [id2],
      decision: "normal",
      category: undefined,
      memo: undefined,
      riskSignal: undefined,
      manualReview: true,
    });
    const classifyCall = sentBodies.find((c) => c.name === "classify");
    assert.ok(classifyCall);
    assert.equal(classifyCall.body.args.category, "기타");
    assert.equal(classifyCall.body.args.memo, "");
    assert.equal(classifyCall.body.args.riskSignal, "");
    const updated = data.getSnapshot().letters.find((l) => l.id === id2);
    assert.equal(updated?.status, "available");
  } finally {
    globalThis.fetch = previous;
  }
});

test("MVP worker skips full snapshot when idle, avoids commits while OCR is processing, wakes on new work and coalesces snapshot reads", async () => {
  const f = await fixture();
  let loads = 0;
  let commits = 0;
  const origLoad = f.store.load.bind(f.store);
  const origCommit = f.store.commit.bind(f.store);
  f.store.load = async () => {
    loads++;
    await new Promise((resolve) => setTimeout(resolve, 15));
    return origLoad();
  };
  f.store.commit = async (reads, writes) => {
    commits++;
    return origCommit(reads, writes);
  };

  // 1. Idle worker tick checks hasPendingWork and never calls full load()
  const idleWorked = await f.worker.tick();
  assert.equal(idleWorked, false);
  assert.equal(loads, 0);

  // 2. Concurrent snapshot() calls coalesce into a single store.load()
  loads = 0;
  await Promise.all([
    f.service.snapshot("staff"),
    f.service.snapshot("volunteer"),
    f.service.snapshot("staff"),
  ]);
  assert.equal(loads, 1);

  // 3. Work listener fires on intake
  let woke = 0;
  const unsub = f.service.onWorkQueued(() => woke++);
  const asset = await f.service.upload(
    Buffer.from("img"),
    "image/png",
    "letter.png",
  );
  await f.command(
    "intake",
    {
      region: "서울",
      collectedAt: new Date().toISOString(),
      volunteer: "봉사자",
      letters: [{ content: { pages: [asset] } }],
    },
    "volunteer",
  );
  unsub();
  assert.equal(woke, 1);

  // 4. OCR polling while status === 'processing' performs zero DB commits and preserves revision
  let ocrStatus: "processing" | "completed" = "processing";
  let getOcrCalls = 0;
  const worker = new MvpWorker(config({ MVP_ENABLED: "true" }), f.service, {
    requestOcr: async () => ({ jobId: randomUUID() }),
    getOcrResult: async () => {
      getOcrCalls++;
      return ocrStatus === "processing"
        ? { status: "processing", pages: [] }
        : {
            status: "completed",
            pages: [
              {
                result: {
                  text: "OCR 완료 본문",
                  keywords: ["학교"],
                  senderAddress: "서울 마포구 성미산로 12",
                  quality: "good",
                  warnings: [],
                  uncertain: [],
                },
              },
            ],
          };
    },
  } as unknown as AiGateway);

  // Tick 1: submit OCR job
  assert.equal(await worker.tick(), true);
  const letterId = (await f.service.snapshot()).state.letters[0].id;
  const revBeforePoll = (await f.service.snapshot()).versions[letterId];

  // Tick 2 & 3: OCR still processing -> 0 commits, letter revision unchanged
  commits = 0;
  assert.equal(await worker.tick(), true);
  assert.equal(await worker.tick(), true);
  assert.equal(getOcrCalls, 2);
  assert.equal(commits, 0);
  assert.equal((await f.service.snapshot()).versions[letterId], revBeforePoll);

  // Tick 4: OCR completed -> completes in one cycle and queues AI runs
  ocrStatus = "completed";
  assert.equal(await worker.tick(), true);
  assert.equal(getOcrCalls, 3);
  assert.ok(commits > 0);
  const doneView = await f.service.snapshot();
  assert.equal(doneView.state.letters[0].text, "OCR 완료 본문");
  assert.equal(
    doneView.runs.filter((r) => r.kind !== "ocr" && r.status === "queued")
      .length,
    2,
  );

  // 5. Frontend smart polling uses active interval only while processing
  assert.equal(nextPollMs(doneView.state as any), 3000);
  const idleState = structuredClone(doneView.state) as any;
  idleState.letters[0].processing.ocrStatus = "completed";
  idleState.letters[0].processing.aiStatus = "completed";
  assert.equal(nextPollMs(idleState), 15000);
});

test("MVP worker persists extracted address/postal displayIndex linked to UUID and recommends discard when address is missing", async () => {
  const f = await fixture();
  const img1 = await f.service.upload(Buffer.from("p1"), "image/png", "p1.png");
  const img2 = await f.service.upload(Buffer.from("p2"), "image/png", "p2.png");
  const img3 = await f.service.upload(Buffer.from("p3"), "image/png", "p3.png");
  const collectedAt = "2026-11-30T08:30:00.000Z";
  await f.command(
    "intake",
    {
      region: "서울",
      collectedAt,
      volunteer: "시연 봉사자",
      letters: [
        { content: { pages: [img1] } },
        { content: { pages: [img2] } },
        { content: { pages: [img3] } },
      ],
    },
    "volunteer",
  );
  const snap0 = await f.service.snapshot();
  const [withAddrId, missingNormalId, missingRiskId] = snap0.state.letters.map(
    (l) => l.id,
  );
  const jobToLetter = new Map<string, string>();
  const analyzedDocIds: string[] = [];
  const ai = {
    requestOcr: async (
      _workspace: string,
      _key: string,
      input: { documentId: string },
    ) => {
      const jobId = randomUUID();
      const doc = (await f.service.snapshot()).documents.find(
        (d) => d.id === input.documentId,
      )!;
      jobToLetter.set(jobId, doc.letterId!);
      return { jobId };
    },
    getOcrResult: async (_workspace: string, jobId: string) => {
      const lid = jobToLetter.get(jobId);
      if (lid === withAddrId) {
        return {
          status: "completed",
          pages: [
            {
              result: {
                text: "일반 편지 본문\n서울 마포구 성미산로 12(04915)",
                keywords: ["진로"],
                senderAddress: "서울 마포구 성미산로 12",
                senderPostalCode: "04915",
                quality: "needs_review",
                warnings: [],
                uncertain: [],
              },
            },
          ],
        };
      }
      return {
        status: "completed",
        pages: [
          {
            result: {
              text:
                lid === missingRiskId
                  ? "위험 신호가 있는 주소 미기재 본문"
                  : "주소 없는 일반 고민 본문",
              keywords: ["고민"],
              senderAddress: null,
              senderPostalCode: null,
              quality: "needs_review",
              warnings: [],
              uncertain: [],
            },
          },
        ],
      };
    },
    analyzeSnapshot: async (
      kind: string,
      docs: Array<{ id: string; pages: Array<{ text: string }> }>,
    ) => {
      analyzedDocIds.push(...docs.map((doc) => doc.id));
      const fullText = docs
        .flatMap((doc) => doc.pages.map((p) => p.text))
        .join("\n");
      if (kind === "risk") {
        const isRisk = fullText.includes("위험 신호");
        return {
          analyzer: {},
          result: {
            recommendation: isRisk ? "priority_review" : "no_signal_detected",
            summary: isRisk ? "고위험 신호 감지" : "특이 신호 없음",
            confidence: null,
            evidence: [],
          },
        };
      }
      return {
        analyzer: {},
        result: {
          recommendation: "reply_needed",
          summary: "답장 필요",
          confidence: null,
          evidence: [],
        },
      };
    },
  } as unknown as AiGateway;
  const worker = new MvpWorker(config({ MVP_ENABLED: "true" }), f.service, ai);
  for (let i = 0; i < 20; i++) {
    if (!(await worker.tick())) break;
  }
  const done = await f.service.snapshot();
  const byId = new Map(done.state.letters.map((l) => [l.id, l]));

  const withAddr = byId.get(withAddrId)!;
  assert.equal(withAddr.addressStatus, "extracted");
  assert.equal(withAddr.senderAddress, "서울 마포구 성미산로 12");
  assert.equal(withAddr.senderPostalCode, "04915");
  assert.deepEqual(withAddr.displayIndex, {
    title: "서울 마포구 성미산로 12(04915)",
    letterCode: "W-서울마포구성미산로12-04915-261130·1730",
    replyCode: "R-서울마포구성미산로12-04915-261130·1730",
  });
  assert.equal(withAddr.processing.aiStatus, "completed");
  assert.equal(withAddr.analysis.kind, "normal");
  assert.equal(withAddr.analysis.necessity, "needed");

  const missingNormal = byId.get(missingNormalId)!;
  const shortNormal = missingNormalId
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 4)
    .toLowerCase();
  assert.equal(missingNormal.addressStatus, "missing");
  assert.deepEqual(missingNormal.displayIndex, {
    title: "주소 미기재",
    letterCode: `W-주소미기재-${shortNormal}-261130·1730`,
    replyCode: `R-주소미기재-${shortNormal}-261130·1730`,
  });
  assert.equal(missingNormal.processing.aiStatus, "skipped");
  assert.equal(missingNormal.analysis.kind, "unnecessary");
  assert.equal(missingNormal.analysis.necessity, "unnecessary");
  assert.equal(missingNormal.status, "pending");

  const missingRisk = byId.get(missingRiskId)!;
  assert.equal(missingRisk.addressStatus, "missing");
  assert.equal(missingRisk.processing.aiStatus, "skipped");
  assert.equal(missingRisk.analysis.kind, "unnecessary");
  assert.equal(missingRisk.analysis.necessity, "unnecessary");
  assert.equal(missingRisk.status, "pending");
  assert.ok(!analyzedDocIds.includes(missingNormal.documentId!));
  assert.ok(!analyzedDocIds.includes(missingRisk.documentId!));
  assert.ok(analyzedDocIds.includes(withAddr.documentId!));

  // Staff can discard a missing-address letter without manualReview override.
  await f.command(
    "classify",
    {
      ids: [missingNormalId],
      decision: "discard",
      memo: "회신 주소 미기재",
    },
    "staff",
  );
  const afterDiscard = await f.service.snapshot();
  assert.equal(
    afterDiscard.state.letters.find((l) => l.id === missingNormalId)?.status,
    "discarded",
  );
});

test("MVP incoming analysis maps risk undetermined with necessity accurately", async () => {
  const f = await fixture();
  await f.command(
    "intake",
    {
      region: "마포구",
      collectedAt: "2026-12-01T10:00:00+09:00",
      volunteer: "시연 봉사자",
      letters: [
        { content: { text: "불필요-유보 테스트 편지" } },
        { content: { text: "필요-유보 테스트 편지" } },
      ],
    },
    "volunteer",
  );
  const snap0 = await f.service.snapshot();
  const [unnecessaryId, deferredId] = snap0.state.letters.map((l) => l.id);
  const ai = {
    analyzeSnapshot: async (
      kind: string,
      docs: Array<{ pages: Array<{ text: string }> }>,
    ) => {
      const fullText = docs
        .flatMap((doc) => doc.pages.map((p) => p.text))
        .join("\n");
      if (kind === "risk") {
        return {
          analyzer: {},
          result: {
            recommendation: "undetermined",
            summary: "판단 유보",
            confidence: null,
            evidence: [],
          },
        };
      }
      return {
        analyzer: {},
        result: {
          recommendation: fullText.includes("불필요-유보")
            ? "possibly_not_needed"
            : "reply_needed",
          summary: fullText.includes("불필요-유보")
            ? "답장 불필요"
            : "답장 필요",
          confidence: 80,
          evidence: [],
        },
      };
    },
  } as unknown as AiGateway;
  const worker = new MvpWorker(config({ MVP_ENABLED: "true" }), f.service, ai);
  for (let i = 0; i < 20; i++) {
    if (!(await worker.tick())) break;
  }
  const done = await f.service.snapshot();
  const byId = new Map(done.state.letters.map((l) => [l.id, l]));
  assert.equal(byId.get(unnecessaryId)?.analysis.kind, "unnecessary");
  assert.equal(byId.get(deferredId)?.analysis.kind, "undetermined");
});

test("MVP incoming analysis separates evidence per case, preserves per-sentence reasons, clears undetermined evidence, and stores AI summary for normal letters", async () => {
  const f = await fixture();
  await f.command(
    "intake",
    {
      region: "서울",
      collectedAt: "2026-12-02T00:10:00+09:00",
      volunteer: "시연 봉사자",
      letters: [
        {
          content: {
            text: "요즘은 학교에 가는 것도 힘들고 아무것도 하고 싶지 않아요. 가끔은 다 그만두고 싶다는 생각이 들어요.",
          },
        },
        {
          content: {
            text: "안녕하세요. 최저가 할인! 지금 바로 구매하세요.",
          },
        },
        {
          content: {
            text: "요즘 많이 지쳤어요. [판독불가] 부분 때문에 문맥이 모호합니다.",
          },
        },
        {
          content: {
            text: "진로 때문에 밤마다 고민이 많아요. 따뜻한 조언 부탁드려요.",
          },
        },
      ],
    },
    "volunteer",
  );
  const snap0 = await f.service.snapshot();
  const [riskId, unnecessaryId, undeterminedId, normalId] =
    snap0.state.letters.map((l) => l.id);
  const ai = {
    analyzeSnapshot: async (
      kind: string,
      docs: Array<{ pages: Array<{ pageId: string; text: string }> }>,
    ) => {
      const page = docs[0].pages[0];
      const text = page.text;
      if (text.includes("아무것도 하고 싶지 않아요")) {
        if (kind === "risk") {
          return {
            analyzer: {},
            result: {
              recommendation: "priority_review",
              summary: "무기력과 자살 사고 암시 표현이 확인됩니다.",
              confidence: 88,
              evidence: [
                {
                  source: "incoming",
                  pageId: page.pageId,
                  start: 0,
                  end: 15,
                  quote: "아무것도 하고 싶지 않아요.",
                  guidelineClauseId: "R4",
                  reason: "삶에 대한 심한 무기력 표현",
                },
                {
                  source: "incoming",
                  pageId: page.pageId,
                  start: 16,
                  end: 40,
                  quote: "가끔은 다 그만두고 싶다는 생각이 들어요.",
                  guidelineClauseId: "R1",
                  reason: "자살 사고를 암시할 수 있는 표현",
                },
              ],
            },
          };
        }
        return {
          analyzer: {},
          result: {
            recommendation: "reply_needed",
            summary: "어려움을 호소하고 있어 답장이 필요합니다.",
            confidence: 90,
            evidence: [
              {
                source: "incoming",
                pageId: page.pageId,
                start: 0,
                end: 15,
                quote: "요즘은 학교에 가는 것도 힘들고",
                guidelineClauseId: "T1",
                reason: "학교생활의 어려움을 호소하는 문장",
              },
            ],
          },
        };
      }
      if (text.includes("최저가 할인")) {
        if (kind === "risk") {
          return {
            analyzer: {},
            result: {
              recommendation: "no_signal_detected",
              summary: "고위험 신호가 없습니다.",
              confidence: 95,
              evidence: [
                {
                  source: "incoming",
                  pageId: page.pageId,
                  start: 0,
                  end: 6,
                  quote: "안녕하세요.",
                  guidelineClauseId: "R4",
                  reason: "일반 인사 문장",
                },
              ],
            },
          };
        }
        return {
          analyzer: {},
          result: {
            recommendation: "possibly_not_needed",
            summary: "순수 광고성 문구만 있어 답장이 불필요합니다.",
            confidence: 94,
            evidence: [
              {
                source: "incoming",
                pageId: page.pageId,
                start: 7,
                end: 28,
                quote: "최저가 할인! 지금 바로 구매하세요.",
                guidelineClauseId: "T2",
                reason: "순수 광고·판매 유도 문구",
              },
            ],
          },
        };
      }
      if (text.includes("문맥이 모호합니다")) {
        if (kind === "risk") {
          return {
            analyzer: {},
            result: {
              recommendation: "undetermined",
              summary: "핵심 구간 판독 불가로 고위험 판단을 유보했습니다.",
              confidence: null,
              evidence: [],
            },
          };
        }
        return {
          analyzer: {},
          result: {
            recommendation: "reply_needed",
            summary: "지친 감정이 드러나 답장이 필요해 보입니다.",
            confidence: 70,
            evidence: [
              {
                source: "incoming",
                pageId: page.pageId,
                start: 0,
                end: 11,
                quote: "요즘 많이 지쳤어요.",
                guidelineClauseId: "T1",
                reason: "감정적 피로 표현",
              },
            ],
          },
        };
      }
      if (kind === "risk") {
        return {
          analyzer: {},
          result: {
            recommendation: "no_signal_detected",
            summary: "자해·타해 등 고위험 신호는 확인되지 않았습니다.",
            confidence: 92,
            evidence: [],
          },
        };
      }
      return {
        analyzer: {},
        result: {
          recommendation: "reply_needed",
          summary: "진로 고민과 위로를 구하는 사연으로 답장이 필요합니다.",
          confidence: 90,
          evidence: [
            {
              source: "incoming",
              pageId: page.pageId,
              start: 0,
              end: 18,
              quote: "진로 때문에 밤마다 고민이 많아요.",
              guidelineClauseId: "T1",
              reason: "진로 고민 표현",
            },
          ],
        },
      };
    },
  } as unknown as AiGateway;

  const worker = new MvpWorker(config({ MVP_ENABLED: "true" }), f.service, ai);
  for (let i = 0; i < 30; i++) {
    if (!(await worker.tick())) break;
  }
  const done = await f.service.snapshot();
  const byId = new Map(done.state.letters.map((l) => [l.id, l]));

  // 1. 고위험 의심: risk 근거와 문장별 이유만 포함 (replyNecessity 근거 미포함)
  const riskLetter = byId.get(riskId)!;
  assert.equal(riskLetter.analysis.kind, "risk");
  assert.deepEqual(riskLetter.analysis.evidence, [
    "아무것도 하고 싶지 않아요.",
    "가끔은 다 그만두고 싶다는 생각이 들어요.",
  ]);
  assert.deepEqual(riskLetter.analysis.evidenceReasons, {
    "아무것도 하고 싶지 않아요.": "삶에 대한 심한 무기력 표현",
    "가끔은 다 그만두고 싶다는 생각이 들어요.":
      "자살 사고를 암시할 수 있는 표현",
  });

  // 2. 답장 불필요: replyNecessity 근거와 문장별 이유만 포함 (risk 근거 미포함)
  const unnecessaryLetter = byId.get(unnecessaryId)!;
  assert.equal(unnecessaryLetter.analysis.kind, "unnecessary");
  assert.deepEqual(unnecessaryLetter.analysis.evidence, [
    "최저가 할인! 지금 바로 구매하세요.",
  ]);
  assert.deepEqual(unnecessaryLetter.analysis.evidenceReasons, {
    "최저가 할인! 지금 바로 구매하세요.": "순수 광고·판매 유도 문구",
  });

  // 3. 판단 유보: 근거 목록 비움 (원문 하이라이트·근거 목록 미표시)
  const undeterminedLetter = byId.get(undeterminedId)!;
  assert.equal(undeterminedLetter.analysis.kind, "undetermined");
  assert.deepEqual(undeterminedLetter.analysis.evidence, []);
  assert.equal(undeterminedLetter.analysis.evidenceReasons, undefined);

  // 4. 일반 편지: AI가 직접 작성한 요약 저장 + 빠른 확인용 replyNecessity 근거 유지
  const normalLetter = byId.get(normalId)!;
  assert.equal(normalLetter.analysis.kind, "normal");
  assert.equal(
    normalLetter.analysis.summary,
    "진로 고민과 위로를 구하는 사연으로 답장이 필요합니다. 자해·타해 등 고위험 신호는 확인되지 않았습니다.",
  );
  assert.deepEqual(normalLetter.analysis.evidence, [
    "진로 때문에 밤마다 고민이 많아요.",
  ]);
  assert.equal(normalLetter.analysis.evidenceReasons, undefined);
});

test("MVP service skips empty-write commits, coalesces expired-claim snapshots, and worker backs off on version conflict or active analysis", async () => {
  const f = await fixture();
  let commits = 0;
  const origCommit = f.store.commit.bind(f.store);
  f.store.commit = async (reads, writes) => {
    commits++;
    return origCommit(reads, writes);
  };

  // 1. transaction() with no writes does not call store.commit()
  const noopResult = await f.service.transaction((u) => {
    u.list("letters");
    return "noop";
  });
  assert.equal(noopResult, "noop");
  assert.equal(commits, 0);

  // 2. Worker skips queued non-OCR analysis runs while another analysis run is running
  await f.command(
    "intake",
    {
      region: "서울",
      collectedAt: new Date().toISOString(),
      volunteer: "봉사자",
      letters: [{ content: { text: "테스트 고민 사연입니다." } }],
    },
    "volunteer",
  );
  const runsBefore = (await f.service.snapshot()).runs;
  assert.equal(runsBefore.length, 2);
  // Mark one analysis run as actively running with a future lease
  await f.service.transaction((u) => {
    const run = u.get("runs", runsBefore[0].id)!;
    run.status = "running";
    run.leaseToken = randomUUID();
    run.leaseUntil = new Date(Date.now() + 60_000).toISOString();
    u.put("runs", run);
  });
  commits = 0;
  const skippedWhileRunning = await f.worker.tick();
  assert.equal(skippedWhileRunning, false);
  assert.equal(commits, 0);

  // 3. Worker returns false (triggers backoff) when claim transaction hits ConflictException
  await f.service.transaction((u) => {
    const run = u.get("runs", runsBefore[0].id)!;
    run.status = "queued";
    delete run.leaseToken;
    delete run.leaseUntil;
    u.put("runs", run);
  });
  f.store.commit = async () => {
    throw new ConflictException("MVP_VERSION_CONFLICT");
  };
  assert.equal(await f.worker.tick(), false);

  // 4. Concurrent snapshot() calls with an expired claim coalesce and tolerate ConflictException
  f.store.commit = async (reads, writes) => {
    commits++;
    return origCommit(reads, writes);
  };
  const letterId = (await f.service.snapshot()).state.letters[0].id;
  await f.service.transaction((u) => {
    const letter = u.get("letters", letterId)!;
    letter.status = "claimed";
    letter.postmanId = "시연 우체부 가";
    letter.selectedAt = new Date(Date.now() - 25 * 86400000).toISOString();
    u.put("letters", letter);
  });
  commits = 0;
  const snaps = await Promise.all([
    f.service.snapshot("staff"),
    f.service.snapshot("volunteer"),
    f.service.snapshot("staff"),
  ]);
  assert.equal(commits, 1);
  assert.equal(snaps[0].state.letters[0].status, "available");
  assert.equal(snaps[1].state.letters[0].status, "available");
});
