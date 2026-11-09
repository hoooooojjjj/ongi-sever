import "reflect-metadata";
import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import sharp from "sharp";
import { loadOcrConfig } from "../src/modules/ai/ocr/ocr.config";
import { createOcrApp } from "../src/modules/ai/ocr/ocr-app";
import { OcrService } from "../src/modules/ai/ocr/ocr.service";
import { ImageProcessor } from "../src/modules/ai/ocr/image.processor";
import { createOcrProvider } from "../src/modules/ai/ocr/providers/provider.factory";
import { MockOcrProvider } from "../src/modules/ai/ocr/providers/mock.provider";
import { ServiceError } from "../src/platform/common/service-error";
import { ImageInfo, OcrProvider } from "../src/modules/ai/ocr/ocr.types";
const key = "standalone-ocr-test-key-000000000000000";
const ocrConfig = (more: Record<string, string> = {}) =>
  loadOcrConfig({
    API_KEYS: JSON.stringify({ test: key }),
    OCR_PROVIDER: "mock",
    ...more,
  });
const image = () =>
  sharp({
    create: { width: 80, height: 120, channels: 3, background: "white" },
  })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer();
const imageInfo: ImageInfo = {
  original: { width: 80, height: 120, orientation: 6, format: "jpeg" },
  processed: { width: 120, height: 80, format: "png" },
  transform: {
    operation: "exif_auto_orient",
    exifOrientation: 6,
    resize: false,
    crop: false,
  },
  warnings: [],
};

test("OCR-only HTTP starts without Supabase, validates uploads before calls and returns compact results", async () => {
  const c = ocrConfig({ MAX_FILE_BYTES: "100000" });
  let calls = 0;
  const provider: OcrProvider = {
    recognize: async (bytes, id) => {
      calls++;
      const metadata = await sharp(bytes).metadata();
      assert.equal(metadata.width, 120);
      assert.equal(metadata.height, 80);
      assert.equal(metadata.exif, undefined);
      const mock = await new MockOcrProvider().recognize(bytes, id);
      return {
        ...mock,
        text: "첫째 줄\n둘째 줄",
        sourceOcr: { ...mock, text: "초안" },
      };
    },
  };
  const { app, doc } = await createOcrApp(c, { provider, logger: false });
  await app.init();
  try {
    const http = app.getHttpServer(),
      jpg = await image();
    await request(http)
      .get("/health/live")
      .expect(200, { status: "ok", mode: "ocr_only" });
    await request(http).get("/health/ready").expect(200);
    await request(http).get("/v1/ocr/jobs/anything").expect(404);
    await request(http)
      .post("/v1/ocr/recognize")
      .attach("file", jpg, "test.jpg")
      .expect(401);
    const post = () =>
      request(http).post("/v1/ocr/recognize").set("X-API-Key", key);
    const missing = await post().expect(400);
    assert.equal(missing.body.error, "FILE_REQUIRED");
    await post().attach("file", Buffer.from("PDF"), "x.pdf").expect(415);
    await post()
      .attach(
        "file",
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2]),
        "bad.png",
      )
      .expect(400);
    await post().attach("file", Buffer.alloc(100001), "huge.png").expect(413);
    await post()
      .field("documentId", "unexpected")
      .attach("file", jpg, "test.jpg")
      .expect(400);
    await post().attach("files", jpg, "wrong-field.jpg").expect(400);
    await post()
      .attach("file", jpg, "one.jpg")
      .attach("file", jpg, "two.jpg")
      .expect(400);
    assert.equal(calls, 0);
    const res = await post().attach("file", jpg, "test.jpg").expect(200);
    assert.equal(res.headers["cache-control"], "no-store");
    assert.equal(res.body.text, "첫째 줄\n둘째 줄");
    assert.match(res.body.requestId, /^[0-9a-f-]{36}$/);
    assert.equal(res.body.imageInfo.processed.width, 120);
    assert.equal(res.body.quality, "recapture_required");
    assert.ok(res.body.warnings.includes("LOW_RESOLUTION"));
    assert.equal(res.body.sourceOcr, undefined);
    assert.equal(res.body.regions, undefined);
    assert.equal(res.body.jobId, undefined);
    assert.equal(calls, 1);
    assert.ok(doc.paths["/v1/ocr/recognize"].post);
    assert.ok(!doc.paths["/v1/ocr/jobs"]);
  } finally {
    await app.close();
  }
});

test("direct HTTP runs the real combined adapters with stubbed external responses, no DB and no hidden retries", async () => {
  const c = ocrConfig({
    OCR_PROVIDER: "clova_gemini",
    CLOVA_INVOKE_URL: "https://example.apigw.ntruss.com/a/general",
    CLOVA_SECRET: "test-secret",
    GEMINI_API_KEY: "test-key",
  });
  let calls = 0,
    fail = false;
  const provider = createOcrProvider(c, (async (url, init) => {
    calls++;
    const body = JSON.parse(init!.body as string);
    if (String(url).endsWith("/general"))
      return new Response(
        JSON.stringify({
          version: "V2",
          images: [
            {
              inferResult: "SUCCESS",
              fields: [{ inferText: "초안", inferConfidence: 0.9 }],
            },
          ],
        }),
      );
    assert.ok(body.contents[0].parts[1].text.includes("초안"));
    if (fail)
      return new Response(
        JSON.stringify({ error: { message: "PRIVATE_KEY_AND_LETTER" } }),
        { status: 503 },
      );
    return new Response(
      JSON.stringify({
        candidates: [
          {
            finishReason: "STOP",
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    text: "이미지 기반 최종문",
                    uncertain: [],
                  }),
                },
              ],
            },
          },
        ],
      }),
    );
  }) as typeof fetch);
  const { app } = await createOcrApp(c, { provider, logger: false });
  await app.init();
  try {
    const jpg = await image();
    const post = () =>
      request(app.getHttpServer())
        .post("/v1/ocr/recognize")
        .set("X-API-Key", key)
        .attach("file", jpg, "letter.jpg");
    const result = await post().expect(200);
    assert.equal(result.body.provider, "clova_gemini");
    assert.equal(result.body.text, "이미지 기반 최종문");
    assert.equal(calls, 2);
    fail = true;
    const failure = await post().expect(503);
    assert.equal(failure.body.error, "GEMINI_UNAVAILABLE");
    assert.equal(JSON.stringify(failure.body).includes("PRIVATE"), false);
    assert.equal(calls, 4);
  } finally {
    await app.close();
  }
});

test("one shared recognition slot rejects concurrent calls and releases after failure", async () => {
  const c = ocrConfig();
  let release!: () => void, started!: () => void;
  const blocked = new Promise<void>((resolve) => (release = resolve));
  const entered = new Promise<void>((resolve) => (started = resolve));
  let calls = 0;
  const provider: OcrProvider = {
    recognize: async (bytes, id) => {
      calls++;
      if (calls === 1) {
        started();
        await blocked;
        throw new ServiceError("GEMINI_TIMEOUT", true);
      }
      return new MockOcrProvider().recognize(bytes, id);
    },
  };
  const service = new OcrService(c, provider, new ImageProcessor(c));
  const first = service.recognizePrepared(Buffer.alloc(0), "p", imageInfo);
  const rejected = assert.rejects(
    first,
    (e: any) => e.code === "GEMINI_TIMEOUT",
  );
  await entered;
  await assert.rejects(
    service.recognizePrepared(Buffer.alloc(0), "p2", imageInfo),
    (e: any) => e.code === "OCR_BUSY" && e.retryable,
  );
  assert.equal(calls, 1);
  release();
  await rejected;
  assert.equal(
    (await service.recognizePrepared(Buffer.alloc(0), "p3", imageInfo))
      .provider,
    "mock",
  );
  assert.equal(calls, 2);
});

test("worker lease check happens after pacing and before billed calls; lost lease never invokes provider", async () => {
  const c = ocrConfig();
  let calls = 0;
  const provider: OcrProvider = {
    recognize: async (bytes, id) => {
      calls++;
      return new MockOcrProvider().recognize(bytes, id);
    },
  };
  const service = new OcrService(c, provider, new ImageProcessor(c));
  await service.recognizePrepared(Buffer.alloc(0), "first", imageInfo);
  const start = Date.now();
  let checkedAt = 0;
  await assert.rejects(
    service.recognizePrepared(Buffer.alloc(0), "lost", imageInfo, async () => {
      checkedAt = Date.now();
      return false;
    }),
    (e: any) => e.code === "WORKER_LEASE_LOST",
  );
  assert.ok(checkedAt - start >= 900);
  assert.equal(calls, 1);
});
