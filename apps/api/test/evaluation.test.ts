import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import {
  measure,
  correctionEffects,
  align,
} from "../../../scripts/evaluation/metrics";
import {
  buildGeminiBody,
  callGemini,
  GeminiCallError,
  generationSettings,
} from "../src/modules/ai/ocr/providers/gemini.client";
import {
  schedule,
  execute,
  Sample,
  Manifest,
  Settings,
  sha,
  atomicJson,
  loadSamples,
  callClova,
} from "../../../scripts/evaluation/core";
import {
  buildReport,
  pairedBootstrap,
  writeReport,
} from "../../../scripts/evaluation/report";
import { OcrResult } from "../src/modules/ai/ocr/ocr.types";
const manifest: Manifest = {
  version: 1,
  datasetVersion: "test",
  imagesDir: ".",
  model: "gemini-4-argon",
  repeats: 3,
  expectedSamples: 2,
  externalProcessingAllowed: true,
  scope: "handwritten_text",
  samples: ["p1", "p2"].map((id) => ({
    id,
    image: id + ".png",
    reference: id + ".txt",
    referenceReviewed: true,
    notes: "",
  })),
};
const settings: Settings = {
  geminiKey: "TEST_KEY_NOT_REAL",
  clovaUrl: "https://example.apigw.ntruss.com/path/general",
  clovaSecret: "TEST_OCR_KEY",
  timeoutMs: 100,
  maxAttempts: 2,
  maxNetworkAttempts: 64,
  intervalMs: 1100,
  maxOutputTokens: 8192,
};
const sample = (id: string, reference = "가나다"): Sample => ({
  id,
  image: Buffer.from(id),
  imageHash: sha(id),
  originalHash: sha(id),
  reference,
  referenceHash: sha(reference),
  referenceReviewed: true,
  info: { width: 700, height: 900, originalOrientation: 1 },
});
const raw = (text: string): OcrResult => ({
  provider: "clova",
  providerVersion: "General-V2",
  text,
  regions: [],
  quality: "unverified",
  warnings: [],
  coordinateSpace: "processed_image_pixels",
});
const geminiResult = (text: string) => ({
  output: { text, uncertain: [] },
  usage: {
    promptTokens: 100,
    outputTokens: 20,
    thoughtTokens: 10,
    totalTokens: 130,
    cachedTokens: 0,
  },
  modelVersion: "gemini-test-version",
  responseId: "test-response",
});
const options = {
  model: manifest.model,
  key: "TEST_KEY",
  timeoutMs: 100,
  maxOutputTokens: 8192,
};
test("evaluation: Hangul NFC, whitespace policy, edit operations and empty-reference handling", () => {
  assert.equal(measure("한글", "한글".normalize("NFD")).cer.rate, 0);
  const m = measure("가 나\n다", "가나다");
  assert.equal(m.cerNoWhitespace.rate, 0);
  assert.ok(m.cer.rate! > 0);
  const a = align(Array.from("가나다"), Array.from("가라다마"));
  assert.equal(a.edits.substitutions, 1);
  assert.equal(a.edits.insertions, 1);
  assert.equal(a.edits.distance, 2);
  assert.equal(measure("", "추가").cer.rate, null);
  assert.equal(measure("원문", "").cer.rate, 1);
  assert.deepEqual(
    correctionEffects("가나다", "가라다", "가나다").repairedReferenceCharacters,
    1,
  );
  assert.equal(
    correctionEffects("가나다", "가나다", "가라다")
      .regressedReferenceCharacters,
    1,
  );
});
test("evaluation: 8 photos x 3 repeats x 2 balanced conditions = 48 separate requests", () => {
  const s = schedule(
    Array.from({ length: 8 }, (_, i) => "p" + i),
    3,
  );
  assert.equal(s.length, 48);
  assert.equal(
    new Set(s.map((x) => `${x.sampleId}:${x.repeat}:${x.mode}`)).size,
    48,
  );
  assert.equal(s.filter((x) => x.mode === "clova_gemini").length, 24);
  assert.ok(s.some((x, i) => i % 2 === 0 && x.mode === "gemini_only"));
  assert.ok(s.some((x, i) => i % 2 === 0 && x.mode === "clova_gemini"));
});
test("evaluation: identical image/config/instruction; only combined condition receives OCR, never the reference", () => {
  const image = Buffer.from("SYNTHETIC_IMAGE");
  const a = buildGeminiBody(image, undefined),
    b = buildGeminiBody(image, "OCR_DRAFT");
  assert.deepEqual(a.contents[0].parts[0], b.contents[0].parts[0]);
  assert.deepEqual(a.generationConfig, b.generationConfig);
  assert.equal(
    a.contents[0].parts.at(-1)!.text,
    b.contents[0].parts.at(-1)!.text,
  );
  assert.equal(JSON.stringify(a).includes("OCR_DRAFT"), false);
  assert.equal(JSON.stringify(b).includes("OCR_DRAFT"), true);
});
test("evaluation: Gemini validates completion, JSON schema, refusal and sanitized errors", async () => {
  const response = (patch: any = {}) => ({
    candidates: [
      {
        finishReason: "STOP",
        content: {
          parts: [{ text: JSON.stringify({ text: "전사문", uncertain: [] }) }],
        },
      },
    ],
    usageMetadata: {
      promptTokenCount: 3,
      candidatesTokenCount: 2,
      thoughtsTokenCount: 1,
      totalTokenCount: 6,
    },
    modelVersion: "test",
    ...patch,
  });
  const ok = await callGemini(options, Buffer.alloc(0), undefined, (async (
    _u,
    init,
  ) => {
    assert.equal((init!.headers as any)["x-goog-api-key"], "TEST_KEY");
    return new Response(JSON.stringify(response()));
  }) as typeof fetch);
  assert.equal(ok.output.text, "전사문");
  assert.equal(ok.usage.thoughtTokens, 1);
  const failed = (body: any, status = 200) =>
    callGemini(
      options,
      Buffer.alloc(0),
      undefined,
      (async () =>
        new Response(JSON.stringify(body), { status })) as typeof fetch,
    );
  await assert.rejects(
    failed(response({ candidates: [{ finishReason: "MAX_TOKENS" }] })),
    (e: any) => e.code === "GEMINI_TRUNCATED",
  );
  await assert.rejects(
    failed({ candidates: [] }),
    (e: any) => e.code === "GEMINI_BLOCKED_OR_EMPTY",
  );
  await assert.rejects(
    failed({ error: { message: "PRIVATE_CONTENT TEST_KEY" } }, 403),
    (e: any) => e.message === "GEMINI_AUTH" && !e.retryable,
  );
  await assert.rejects(
    failed(
      response({
        candidates: [
          { finishReason: "STOP", content: { parts: [{ text: "not JSON" }] } },
        ],
      }),
    ),
    (e: any) => e.code === "GEMINI_INVALID_OUTPUT",
  );
});
test("evaluation: timeout is bounded and only transient errors are retryable", async () => {
  const hold = setInterval(() => {}, 1000);
  try {
    await assert.rejects(
      callGemini(
        options,
        Buffer.alloc(0),
        undefined,
        ((_u, init) =>
          new Promise((_resolve, reject) =>
            init!.signal!.addEventListener("abort", () =>
              reject(init!.signal!.reason),
            ),
          )) as typeof fetch,
      ),
      (e: any) => e.code === "GEMINI_TIMEOUT" && e.retryable,
    );
  } finally {
    clearInterval(hold);
  }
  await assert.rejects(
    callClova(
      settings,
      Buffer.alloc(0),
      "p",
      (async () =>
        new Response(JSON.stringify({ code: "0002", message: "SECRET" }), {
          status: 401,
        })) as typeof fetch,
    ),
    (e: any) => e.code === "PROVIDER_AUTH" && !e.retryable,
  );
});
test("evaluation: freeze CLOVA, persist all repetitions, resume without recalls, score failures and regressions", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ongi-eval-"));
  const path = join(dir, "state.json");
  let clova = 0,
    gemini = 0;
  const progress: string[] = [];
  const samples = [sample("p1"), sample("p2")];
  let first = true;
  const overrides = {
    sleep: async () => {},
    clova: async () => {
      clova++;
      return raw("가라다");
    },
    gemini: async (_s: any, _b: any, draft?: string) => {
      gemini++;
      if (first) {
        first = false;
        throw new GeminiCallError("GEMINI_UNAVAILABLE", true);
      }
      return geminiResult(draft === undefined ? "가라다" : "가나다");
    },
  };
  try {
    const state = await execute(
      manifest,
      samples,
      settings,
      path,
      (e) => progress.push(JSON.stringify(e)),
      overrides,
    );
    assert.equal(clova, 2);
    assert.equal(gemini, 13);
    assert.equal(Object.keys(state.rows).length, 12);
    assert.equal(state.attempts.length, 15);
    await execute(manifest, samples, settings, path, () => {}, overrides);
    assert.equal(gemini, 13);
    assert.equal(clova, 2);
    assert.equal(progress.join("").includes("가나다"), false);
    const report = await writeReport(dir, manifest, samples, state);
    assert.equal(report.byMode.clova_gemini.primary.cerNoWhitespace.macro, 0);
    assert.ok(report.pairedComparison.meanDeltaCER! < 0);
    assert.equal(report.byPhoto.length, 2);
    assert.ok(
      report.details.some(
        (x) => x.correctionEffects?.repairedReferenceCharacters === 1,
      ),
    );
    const modified = structuredClone(state);
    const key = Object.keys(modified.rows)[0];
    modified.rows[key].status = "failed";
    assert.ok(
      buildReport(manifest, samples, modified).byMode[modified.rows[key].mode]
        .failedOrPending > 0,
    );
    const notReviewed = samples.map((s) => ({
      ...s,
      referenceReviewed: false,
    }));
    assert.throws(
      () => buildReport(manifest, notReviewed, state),
      (e: any) => e.code === "EVAL_REFERENCES_NOT_REVIEWED",
    );
    await assert.rejects(
      execute(
        { ...manifest, model: "gemini-3.8-flash" },
        samples,
        settings,
        path,
        () => {},
        overrides,
      ),
      (e: any) => e.code === "EVAL_RUN_CONFIGURATION_CHANGED",
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test("evaluation: known billed response without final checkpoint is marked interrupted, never silently repeated", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ongi-interrupt-"));
  const path = join(dir, "state.json");
  const m = { ...manifest, repeats: 1 };
  const samples = [sample("p1"), sample("p2")];
  let calls = 0;
  const overrides = {
    sleep: async () => {},
    clova: async () => raw("가나다"),
    gemini: async () => {
      calls++;
      return geminiResult("가나다");
    },
  };
  try {
    const state = await execute(
      m,
      samples,
      settings,
      path,
      () => {},
      overrides,
    );
    delete state.rows[Object.keys(state.rows)[0]];
    await atomicJson(path, state);
    const resumed = await execute(
      m,
      samples,
      settings,
      path,
      () => {},
      overrides,
    );
    assert.equal(calls, 4);
    assert.ok(
      Object.values(resumed.rows).some((r) => r.status === "interrupted"),
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test("evaluation: call budget, data consent and authentication failures stop additional calls", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ongi-limits-"));
  let calls = 0;
  const samples = [sample("p1"), sample("p2")];
  const overrides = {
    sleep: async () => {},
    clova: async () => {
      calls++;
      return raw("가나다");
    },
    gemini: async () => {
      calls++;
      throw new GeminiCallError("GEMINI_AUTH");
    },
  };
  try {
    await assert.rejects(
      execute(
        { ...manifest, externalProcessingAllowed: false },
        samples,
        settings,
        join(dir, "no.json"),
        () => {},
        overrides,
      ),
      (e: any) => e.code === "EVAL_EXTERNAL_PROCESSING_NOT_ENABLED",
    );
    assert.equal(calls, 0);
    await assert.rejects(
      execute(
        manifest,
        samples,
        { ...settings, maxNetworkAttempts: 1 },
        join(dir, "cap.json"),
        () => {},
        overrides,
      ),
      (e: any) => e.code === "EVAL_CALL_LIMIT_REACHED",
    );
    assert.equal(calls, 1);
    calls = 0;
    await assert.rejects(
      execute(
        manifest,
        samples,
        settings,
        join(dir, "auth.json"),
        () => {},
        overrides,
      ),
      (e: any) => e.code === "GEMINI_AUTH",
    );
    assert.equal(calls, 3);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test("evaluation: validates image bytes/orientation, missing and duplicate images without external requests", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ongi-images-"));
  try {
    const image = await sharp({
      create: { width: 100, height: 200, channels: 3, background: "white" },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    await writeFile(join(dir, "p1.png"), image);
    const m = {
      ...manifest,
      expectedSamples: 1,
      samples: [manifest.samples[0]],
    };
    await writeFile(join(dir, "p1.txt"), "가나다");
    const samples = await loadSamples(join(dir, "manifest.json"), m);
    assert.equal(samples[0].info.width, 200);
    assert.equal((await sharp(samples[0].image).metadata()).exif, undefined);
    await assert.rejects(
      loadSamples(join(dir, "manifest.json"), manifest),
      (e: any) => e.code === "EVAL_IMAGE_MISSING",
    );
    await writeFile(join(dir, "p2.png"), image);
    await assert.rejects(
      loadSamples(join(dir, "manifest.json"), manifest),
      (e: any) => e.code === "EVAL_DUPLICATE_IMAGES",
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test("evaluation: paired uncertainty uses photos, not repeated requests as independent samples", () => {
  assert.equal(pairedBootstrap([0]), null);
  const ci = pairedBootstrap([-0.1, -0.2, 0.1]);
  assert.ok(ci && ci.low <= ci.high);
  assert.deepEqual(ci, pairedBootstrap([-0.1, -0.2, 0.1]));
});

test("budget pilot: Flash-Lite uses minimal thinking, same limits in both conditions, Argon keeps low", () => {
  const lite = generationSettings("gemini-3.5-flash-lite", 4096);
  assert.equal(lite.thinkingConfig.thinkingLevel, "minimal");
  assert.equal(lite.maxOutputTokens, 4096);
  assert.equal(
    generationSettings("gemini-4-argon", 8192).thinkingConfig.thinkingLevel,
    "low",
  );
  const image = Buffer.from("synthetic");
  const direct = buildGeminiBody(
    image,
    undefined,
    4096,
    "gemini-3.5-flash-lite",
  );
  const combined = buildGeminiBody(
    image,
    "draft",
    4096,
    "gemini-3.5-flash-lite",
  );
  assert.deepEqual(direct.generationConfig, combined.generationConfig);
  assert.equal(schedule(["page-2", "page-5"], 1).length, 4);
});
