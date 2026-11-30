import { PgAnalysisRepo } from "./analysis-support";
import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import sharp from "sharp";
import { createOcrProvider } from "../src/modules/ai/ocr/providers/provider.factory";
import { loadConfig } from "../src/platform/config";
import { createApp } from "../src/app";
import { OcrWorker } from "../src/modules/ai/jobs/jobs.worker";
import { config, database, PgRepo, MemoryStorage } from "./support";
const combinedConfig = (more: Record<string, string> = {}) =>
  config({
    OCR_PROVIDER: "clova_gemini",
    CLOVA_INVOKE_URL: "https://example.apigw.ntruss.com/path/general",
    CLOVA_SECRET: "test-clova-secret",
    GEMINI_API_KEY: "test-gemini-secret",
    ...more,
  });
const clovaBody = (text = "오인식 초안") => ({
  version: "V2",
  images: [
    {
      inferResult: "SUCCESS",
      fields: [
        {
          inferText: text,
          inferConfidence: 0.9,
          boundingPoly: { vertices: [{ x: 12, y: 23 }] },
          lineBreak: true,
        },
      ],
    },
  ],
});
const geminiBody = (
  text = "최종 전사\n둘째 줄",
  uncertain: { quote: string; note: string }[] = [],
) => ({
  candidates: [
    {
      finishReason: "STOP",
      content: {
        parts: [
          {
            text: JSON.stringify({
              text,
              uncertain,
              keywords: ["학교", "관계", "고립감", "일상", "고민"],
            }),
          },
        ],
      },
    },
  ],
  modelVersion: "gemini-3.5-flash-lite",
});
test("combined adapter sends identical image with CLOVA draft, preserves source coordinates only and flags review", async () => {
  const image = Buffer.from("private PNG bytes");
  let calls = 0;
  const provider = createOcrProvider(combinedConfig(), (async (url, init) => {
    calls++;
    const body = JSON.parse(init!.body as string);
    if (calls === 1) {
      assert.ok(String(url).endsWith("/general"));
      assert.equal(body.images[0].data, image.toString("base64"));
      return new Response(JSON.stringify(clovaBody()));
    }
    assert.ok(String(url).includes("gemini-3.5-flash-lite:generateContent"));
    assert.equal(
      (init!.headers as any)["x-goog-api-key"],
      "test-gemini-secret",
    );
    const parts = body.contents[0].parts;
    assert.equal(parts[0].inlineData.data, image.toString("base64"));
    assert.ok(parts[1].text.includes("오인식 초안"));
    assert.equal(body.generationConfig.maxOutputTokens, 4096);
    assert.equal(body.generationConfig.thinkingConfig.thinkingLevel, "minimal");
    return new Response(
      JSON.stringify(
        geminiBody("최종 전사\n[판독불가]", [
          { quote: "[판독불가]", note: "흐림" },
        ]),
      ),
    );
  }) as typeof fetch);
  const result = await provider.recognize(image, "p1");
  assert.equal(calls, 2);
  assert.equal(result.provider, "clova_gemini");
  assert.deepEqual(result.keywords, ["학교", "관계", "고립감", "일상", "고민"]);
  assert.equal(result.quality, "needs_review");
  assert.equal(result.sourceOcr!.text, "오인식 초안");
  assert.deepEqual(result.sourceOcr!.regions[0].vertices, [{ x: 12, y: 23 }]);
  assert.ok(
    result.regions.every(
      (r) => r.confidence === null && r.needsReview && r.vertices.length === 0,
    ),
  );
  assert.ok(result.warnings.includes("UNCERTAIN_TRANSCRIPTION"));
});
test("CLOVA failures stop the chain; Gemini auth/quota/truncation cannot become a successful CLOVA-only result", async () => {
  let calls = 0;
  const failure = createOcrProvider(combinedConfig(), (async () => {
    calls++;
    return new Response(JSON.stringify({ code: "0002", message: "private" }), {
      status: 401,
    });
  }) as typeof fetch);
  await assert.rejects(
    failure.recognize(Buffer.alloc(0), "p"),
    (e: any) => e.code === "PROVIDER_AUTH" && !e.retryable,
  );
  assert.equal(calls, 1);
  for (const [status, body, code, retry] of [
    [403, { error: { message: "private" } }, "GEMINI_AUTH", false],
    [429, { error: {} }, "GEMINI_RATE_OR_QUOTA", true],
    [
      200,
      { candidates: [{ finishReason: "MAX_TOKENS" }] },
      "GEMINI_TRUNCATED",
      false,
    ],
    [200, geminiBody("bad\u0001text"), "GEMINI_INVALID_OUTPUT", false],
  ] as const) {
    let n = 0;
    const p = createOcrProvider(
      combinedConfig(),
      (async () =>
        new Response(JSON.stringify(++n === 1 ? clovaBody() : body), {
          status: n === 1 ? 200 : status,
        })) as typeof fetch,
    );
    await assert.rejects(
      p.recognize(Buffer.alloc(0), "p"),
      (e: any) =>
        e.code === code &&
        e.retryable === retry &&
        !e.message.includes("private"),
    );
    assert.equal(n, 2);
  }
});
test("empty CLOVA draft still reaches Gemini with the image", async () => {
  let n = 0;
  const provider = createOcrProvider(combinedConfig(), (async (_url, init) => {
    if (++n === 1)
      return new Response(
        JSON.stringify({
          version: "V2",
          images: [{ inferResult: "SUCCESS", fields: [] }],
        }),
      );
    assert.ok(
      JSON.parse(init!.body as string).contents[0].parts[1].text.includes(
        '"referenceOcrText":""',
      ),
    );
    return new Response(JSON.stringify(geminiBody("손글씨 발견")));
  }) as typeof fetch);
  const r = await provider.recognize(Buffer.alloc(0), "p");
  assert.equal(r.text, "손글씨 발견");
  assert.equal(r.sourceOcr!.quality, "no_text_detected");
  assert.ok(!r.warnings.includes("NO_TEXT_DETECTED_NOT_EMPTY_LETTER"));
});
test("combined mode requires keys, fixed budget model and enough lease time", () => {
  assert.throws(() => combinedConfig({ GEMINI_API_KEY: "" }), /GEMINI_API_KEY/);
  assert.throws(
    () => combinedConfig({ GEMINI_MODEL: "gemini-expensive" }),
    /GEMINI_MODEL/,
  );
  assert.throws(
    () => combinedConfig({ CLOVA_TIMEOUT_MS: "60000", LEASE_SECONDS: "120" }),
    /LEASE_SECONDS/,
  );
  assert.equal(
    combinedConfig({ CLOVA_TIMEOUT_MS: "60000", LEASE_SECONDS: "150" })
      .LEASE_SECONDS,
    150,
  );
  const { OCR_PROVIDER, ...env } = {
    API_KEYS: '{"test":"abcdefghijklmnopqrstuvwxyz123456"}',
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "test",
    CLOVA_INVOKE_URL: "https://example.apigw.ntruss.com/a/general",
    CLOVA_SECRET: "test",
    GEMINI_API_KEY: "test",
    OCR_PROVIDER: "unused",
  };
  assert.equal(loadConfig(env).OCR_PROVIDER, "clova_gemini");
});
test("HTTP + migrated DB + worker persists final/source text under combined provider and version; idempotent reads do not recall providers", async () => {
  const db = await database();
  const c = combinedConfig(),
    repo = new PgRepo(db, c),
    storage = new MemoryStorage();
  let calls = 0;
  const provider = createOcrProvider(
    c,
    (async () =>
      new Response(
        JSON.stringify(++calls % 2 === 1 ? clovaBody() : geminiBody()),
      )) as typeof fetch,
  );
  const { app } = await createApp(c, {
    analysisRepo: new PgAnalysisRepo(db),
    repo,
    storage,
    provider,
    logger: false,
  });
  await app.init();
  try {
    const image = await sharp({
      create: { width: 700, height: 800, channels: 3, background: "white" },
    })
      .png()
      .toBuffer();
    const post = () =>
      request(app.getHttpServer())
        .post("/v1/ocr/jobs")
        .set("X-API-Key", c.keys.alpha)
        .set("Idempotency-Key", "combined-api-test")
        .field(
          "metadata",
          JSON.stringify({
            documentId: "combined-letter",
            documentType: "incoming_letter",
            pageIds: ["front"],
          }),
        )
        .attach("files", image, "front.png");
    const { body } = await post().expect(202);
    await app.get(OcrWorker).tick();
    const r = await request(app.getHttpServer())
      .get(`/v1/ocr/jobs/${body.jobId}/result`)
      .set("X-API-Key", c.keys.alpha)
      .expect(200);
    assert.equal(r.body.status, "completed");
    assert.equal(r.body.provider, "clova_gemini");
    assert.equal(r.body.pipelineVersion, "clova-gemini-handwriting-v1");
    assert.equal(r.body.pages[0].result.text, "최종 전사\n둘째 줄");
    assert.equal(r.body.pages[0].result.sourceOcr.text, "오인식 초안");
    const repeated = await post().expect(202);
    assert.equal(repeated.body.jobId, body.jobId);
    await app.get(OcrWorker).tick();
    assert.equal(calls, 2);
    const forbidden = await db.query<{ allowed: boolean }>(
      "select has_function_privilege('anon','public.ocr_reserve(jsonb,jsonb)','execute') as allowed",
    );
    assert.equal(forbidden.rows[0].allowed, false);
  } finally {
    await app.close();
    await db.close();
  }
});

test("combined OCR extracts and normalizes return address and postal code and keeps them at the end of text", async () => {
  const image = Buffer.from("synthetic PNG bytes");
  const runCase = async (payload: Record<string, unknown>) => {
    let calls = 0;
    const provider = createOcrProvider(combinedConfig(), (async () => {
      calls++;
      if (calls === 1) return new Response(JSON.stringify(clovaBody("초안")));
      return new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "STOP",
              content: {
                parts: [{ text: JSON.stringify(payload) }],
              },
            },
          ],
          modelVersion: "gemini-3.5-flash-lite",
        }),
      );
    }) as typeof fetch);
    return provider.recognize(image, "p-addr");
  };

  const withPostal = await runCase({
    text: "고민 본문입니다.",
    uncertain: [],
    keywords: ["진로"],
    senderAddress:
      "편지 답장 받으실 주소: 서울 가상구 테스트로 12 101호 (우편번호) 04915",
    senderPostalCode: "04915",
  });
  assert.equal(withPostal.senderAddress, "서울 가상구 테스트로 12 101호");
  assert.equal(withPostal.senderPostalCode, "04915");
  assert.equal(
    withPostal.text,
    "고민 본문입니다.\n서울 가상구 테스트로 12 101호(04915)",
  );

  const withoutPostal = await runCase({
    text: "고민 본문입니다.\n서울 가상구 테스트로 12",
    uncertain: [],
    keywords: ["일상"],
    senderAddress: "서울 가상구 테스트로 12",
    senderPostalCode: null,
  });
  assert.equal(withoutPostal.senderAddress, "서울 가상구 테스트로 12");
  assert.equal(withoutPostal.senderPostalCode, null);
  assert.equal(withoutPostal.text, "고민 본문입니다.\n서울 가상구 테스트로 12");

  const missing = await runCase({
    text: "주소 없는 본문입니다.",
    uncertain: [],
    keywords: [],
    senderAddress: null,
    senderPostalCode: null,
  });
  assert.equal(missing.senderAddress, null);
  assert.equal(missing.senderPostalCode, null);
  assert.equal(missing.text, "주소 없는 본문입니다.");
});
