import { PgAnalysisRepo } from "./analysis-support";
import "reflect-metadata";
import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import sharp from "sharp";
import { createApp } from "../src/app";
import { OcrWorker } from "../src/modules/ai/jobs/jobs.worker";
import { ImageProcessor } from "../src/modules/ai/ocr/image.processor";
import { ServiceError } from "../src/platform/common/service-error";
import { MockOcrProvider } from "../src/modules/ai/ocr/providers/mock.provider";
import { config, database, PgRepo, MemoryStorage } from "./support";
const key = "alpha-test-credential-000000000000000";
const metadata = {
  documentId: "letter-001",
  documentType: "incoming_letter",
  pageIds: ["front", "back"],
};
test("HTTP + actual SQL + worker: authentication, limits, idempotency, order, isolation, partial failures and retry", async () => {
  const db = await database();
  const c = config({
    MAX_PAGES: "2",
    MAX_TOTAL_PIXELS: "3000000",
    MAX_FILE_BYTES: "100000",
  });
  const repo = new PgRepo(db, c),
    storage = new MemoryStorage();
  let behavior: "mock" | "partial" | "timeout" = "mock";
  let attempts = 0;
  const provider = {
    recognize: async (b: Buffer, id: string) => {
      attempts++;
      if (behavior === "timeout")
        throw new ServiceError("PROVIDER_TIMEOUT", true);
      if (behavior === "partial" && attempts % 2 === 0)
        throw new ServiceError("PROVIDER_AUTH");
      return new MockOcrProvider().recognize(b, id);
    },
  };
  const { app } = await createApp(c, {
    analysisRepo: new PgAnalysisRepo(db),
    repo,
    storage,
    provider,
    logger: false,
  });
  await app.init();
  const http = app.getHttpServer();
  const image = await sharp({
    create: { width: 1000, height: 1000, channels: 3, background: "#eee" },
  })
    .png()
    .toBuffer();
  const post = (
    m: any = metadata,
    idempotency = "test-key",
    images = [image, image],
  ) => {
    let q = request(http)
      .post("/v1/ocr/jobs")
      .set("X-API-Key", key)
      .set("Idempotency-Key", idempotency)
      .field("metadata", JSON.stringify(m));
    for (const b of images) q = q.attach("files", b, "page.png");
    return q;
  };
  try {
    await request(http).get("/health/live").expect(200);
    await request(http).get("/health/ready").expect(200);
    await request(http).post("/v1/ocr/jobs").expect(401);
    await request(http)
      .get("/v1/ocr/jobs/00000000-0000-4000-a000-000000000000")
      .expect(401);
    await post(
      { ...metadata, pageIds: ["duplicate", "duplicate"] },
      "duplicate",
    ).expect(400);
    await post({ ...metadata, pageIds: ["a"] }, "unsupported", [
      Buffer.from("PDF PRIVATE_TEXT"),
    ]).expect(415);
    await post({ ...metadata, pageIds: ["a"] }, "corrupt", [
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2]),
    ]).expect(400);
    await post({ ...metadata, pageIds: ["a", "b", "c"] }, "count", [
      image,
      image,
      image,
    ]).expect(413);
    await post({ ...metadata, pageIds: ["a"] }, "bytes", [
      Buffer.alloc(100001),
    ]).expect(413);
    const first = await post().expect(202);
    assert.ok(first.headers.location.endsWith(first.body.jobId));
    const again = await post().expect(202);
    assert.equal(again.body.jobId, first.body.jobId);
    assert.equal(again.body.reused, true);
    await post({ ...metadata, documentType: "reply_letter" }).expect(409);
    const reversed = { ...metadata, pageIds: ["back", "front"] };
    await post(reversed).expect(409);
    await request(http)
      .get(`/v1/ocr/jobs/${first.body.jobId}`)
      .set("X-API-Key", "beta-test-credential-0000000000000000")
      .expect(404);
    await app.get(OcrWorker).tick();
    const result = await request(http)
      .get(`/v1/ocr/jobs/${first.body.jobId}/result`)
      .set("X-API-Key", key)
      .expect(200);
    assert.equal(result.body.status, "completed");
    assert.deepEqual(
      result.body.pages.map((p: any) => p.pageKey),
      ["front", "back"],
    );
    assert.equal(result.body.pages[0].result.provider, "mock");
    assert.ok(result.body.pages[0].result.text.includes("[MOCK]"));
    assert.equal(JSON.stringify(result.body).includes("original_path"), false);
    behavior = "partial";
    attempts = 0;
    const partial = await post(metadata, "partial").expect(202);
    await app.get(OcrWorker).tick();
    const pr = await request(http)
      .get(`/v1/ocr/jobs/${partial.body.jobId}/result`)
      .set("X-API-Key", key)
      .expect(200);
    assert.equal(pr.body.status, "partial_failed");
    assert.equal(pr.body.isCompleteTranscript, false);
    assert.equal(pr.body.pages[1].errorCode, "PROVIDER_AUTH");
    behavior = "timeout";
    attempts = 0;
    const retry = await post({ ...metadata, pageIds: ["a"] }, "retry", [
      image,
    ]).expect(202);
    for (let i = 0; i < 3; i++) {
      await db.query("update ocr_jobs set available_at=now() where id=$1", [
        retry.body.jobId,
      ]);
      await app.get(OcrWorker).tick();
    }
    assert.equal(attempts, 3);
    assert.equal((await repo.get(retry.body.jobId))!.status, "failed");
    // Error filter returns stable codes only, never library/provider internals or credentials.
    const fail = await request(http)
      .get("/v1/ocr/jobs/not-a-uuid")
      .set("X-API-Key", key)
      .expect(400);
    assert.equal(JSON.stringify(fail.body).includes(key), false);
    assert.equal(JSON.stringify(fail.body).includes("PRIVATE_TEXT"), false);
  } finally {
    await app.close();
    await db.close();
  }
});
test("image decoding, EXIF direction/metadata removal, pixel limit and conservative quality flags", async () => {
  const c = config();
  const processor = new ImageProcessor(c);
  const jpeg = await sharp({
    create: { width: 100, height: 200, channels: 3, background: "white" },
  })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer();
  const p = await processor.prepare(jpeg);
  assert.equal(p.original.equals(jpeg), true);
  assert.equal(p.info.processed.width, 200);
  assert.equal(p.info.processed.height, 100);
  assert.equal((await sharp(p.processed).metadata()).exif, undefined);
  assert.equal(p.info.transform.exifOrientation, 6);
  assert.ok(p.info.warnings.includes("POSSIBLE_BLUR"));
  assert.ok(p.info.warnings.includes("LOW_RESOLUTION"));
  const limited = new ImageProcessor(config({ MAX_IMAGE_PIXELS: "100" }));
  await assert.rejects(
    limited.prepare(jpeg),
    (e: any) => e.getStatus() === 413,
  );
});

test("background worker polling processes uploads; no-text remains distinct, private errors never reach logs", async () => {
  const db = await database();
  const c = config({ WORKER_ENABLED: "true", POLL_MS: "100" }),
    repo = new PgRepo(db, c),
    storage = new MemoryStorage();
  let fail = false;
  const { normalizeClova } =
    await import("../src/modules/ai/ocr/providers/clova.provider");
  const provider = {
    recognize: async (_b: Buffer, id: string) => {
      if (fail) throw new Error("PRIVATE_LETTER_SECRET_KEY");
      return normalizeClova(
        { version: "V2", images: [{ inferResult: "SUCCESS", fields: [] }] },
        id,
      );
    },
  };
  const { app } = await createApp(c, {
    analysisRepo: new PgAnalysisRepo(db),
    repo,
    storage,
    provider,
    logger: false,
  });
  await app.init();
  const logs: string[] = [];
  const saved = { log: console.log, warn: console.warn, error: console.error };
  for (const name of ["log", "warn", "error"] as const)
    console[name] = (...args: any[]) => {
      logs.push(args.join(" "));
    };
  try {
    const image = await sharp({
      create: { width: 700, height: 800, channels: 3, background: "white" },
    })
      .png()
      .toBuffer();
    for (const scenario of ["empty", "private-error"]) {
      fail = scenario === "private-error";
      const r = await request(app.getHttpServer())
        .post("/v1/ocr/jobs")
        .set("X-API-Key", key)
        .set("Idempotency-Key", scenario)
        .field("metadata", JSON.stringify({ ...metadata, pageIds: ["front"] }))
        .attach("files", image, "test.png")
        .expect(202);
      const deadline = Date.now() + 6000;
      let job;
      do {
        job = await repo.get(r.body.jobId);
        if (job!.completed_at) break;
        await new Promise((resolve) => setTimeout(resolve, 50));
      } while (Date.now() < deadline);
      assert.ok(job!.completed_at);
      const page = (await repo.pages(r.body.jobId))[0];
      if (fail) {
        assert.equal(page.error_code, "OCR_INTERNAL_ERROR");
        assert.equal(job!.status, "failed");
      } else {
        assert.equal(page.result!.quality, "no_text_detected");
        assert.equal(page.result!.text, "");
      }
    }
    assert.equal(logs.join("").includes("PRIVATE_LETTER_SECRET_KEY"), false);
    assert.equal(logs.join("").includes(key), false);
  } finally {
    Object.assign(console, saved);
    await app.close();
    await db.close();
  }
});
