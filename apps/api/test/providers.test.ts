import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ClovaOcrProvider,
  normalizeClova,
  providerFailure,
} from "../src/modules/ai/ocr/providers/clova.provider";
import { config } from "./support";
import { ServiceError } from "../src/platform/common/service-error";
const response = (fields: any[] = []) => ({
  version: "V2",
  images: [{ inferResult: "SUCCESS", fields }],
});
test("CLOVA normalization preserves spelling, field IDs, polygons and line breaks", () => {
  const r = normalizeClova(
    response([
      {
        inferText: "안 녕",
        inferConfidence: 0.91,
        boundingPoly: { vertices: [{ x: 1, y: 2 }] },
        lineBreak: true,
      },
      { inferText: "그데로", inferConfidence: 0.5, lineBreak: false },
    ]),
    "p1",
  );
  assert.equal(r.text, "안 녕\n그데로");
  assert.equal(r.regions[1].id, "p1:r2");
  assert.deepEqual(r.regions[0].vertices, [{ x: 1, y: 2 }]);
  assert.equal(r.quality, "needs_review");
  assert.equal(normalizeClova(response(), "p").quality, "no_text_detected");
  assert.throws(() => normalizeClova(null, "p"), ServiceError);
});
test("provider request sends private bytes, V2/ko, secret header; no public URL or fallback", async () => {
  const c = config();
  let called = false;
  const provider = new ClovaOcrProvider(c, (async (_url, init) => {
    called = true;
    const body = JSON.parse(init!.body as string);
    assert.equal(body.version, "V2");
    assert.equal(body.lang, "ko");
    assert.equal(
      body.images[0].data,
      Buffer.from("synthetic").toString("base64"),
    );
    assert.equal(body.images[0].url, undefined);
    assert.equal((init!.headers as any)["X-OCR-SECRET"], c.CLOVA_SECRET);
    return new Response(JSON.stringify(response()));
  }) as typeof fetch);
  assert.equal(
    (await provider.recognize(Buffer.from("synthetic"), "p")).provider,
    "clova",
  );
  assert.equal(called, true);
});
test("HTTP and CLOVA codes distinguish permanent errors from transient errors", () => {
  for (const [status, code, retry] of [
    [401, "0002", false],
    [400, "0025", true],
    [400, "0023", false],
    [500, "1021", false],
    [500, "0501", true],
    [400, "0011", false],
  ] as const)
    assert.equal(providerFailure(status, code).retryable, retry);
});
test("timeout aborts and sanitizes provider errors without response/secret leakage", async () => {
  const c = config({ CLOVA_TIMEOUT_MS: "100" });
  const provider = new ClovaOcrProvider(
    c,
    ((_url, init) =>
      new Promise((_r, reject) => {
        init!.signal!.addEventListener("abort", () =>
          reject(init!.signal!.reason),
        );
      })) as typeof fetch,
  );
  // AbortSignal.timeout uses an unreferenced timer; keep test process alive.
  const hold = setInterval(() => {}, 1000);
  try {
    await assert.rejects(
      provider.recognize(Buffer.alloc(0), "p"),
      (e: any) => e.code === "PROVIDER_TIMEOUT" && e.retryable,
    );
  } finally {
    clearInterval(hold);
  }
  const rejected = new ClovaOcrProvider(
    c,
    (async () =>
      new Response(
        JSON.stringify({ code: "0002", message: "PRIVATE TEXT AND SECRET" }),
        { status: 401 },
      )) as typeof fetch,
  );
  await assert.rejects(
    rejected.recognize(Buffer.alloc(0), "p"),
    (e: any) => e.message === "PROVIDER_AUTH",
  );
});
