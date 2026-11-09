import { createHash, randomUUID } from "node:crypto";
import {
  readFile,
  writeFile,
  mkdir,
  rename,
  stat,
  readdir,
} from "node:fs/promises";
import { resolve, dirname, join, extname, isAbsolute } from "node:path";
import { z } from "zod";
import sharp from "sharp";
import {
  callGemini,
  GeminiCallError,
  PROMPT_VERSION,
  INSTRUCTION,
  Usage,
  generationSettings,
} from "../../apps/api/src/modules/ai/ocr/providers/gemini.client";
import {
  normalizeClova,
  providerFailure,
} from "../../apps/api/src/modules/ai/ocr/providers/clova.provider";
import { ServiceError } from "../../apps/api/src/platform/common/service-error";
import { OcrResult } from "../../apps/api/src/modules/ai/ocr/ocr.types";
export const sha = (value: string | Buffer) =>
  createHash("sha256").update(value).digest("hex");
const num = (min: number, max: number) => z.number().int().min(min).max(max);
export const manifestSchema = z
  .object({
    version: z.literal(1),
    datasetVersion: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
    imagesDir: z.string(),
    model: z.string().regex(/^gemini-[a-z0-9.-]+$/),
    repeats: num(1, 5),
    expectedSamples: num(1, 20),
    externalProcessingAllowed: z.boolean(),
    scope: z.literal("handwritten_text"),
    samples: z
      .array(
        z.object({
          id: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
          image: z.string(),
          reference: z.string(),
          referenceReviewed: z.boolean(),
          referenceSha256: z
            .string()
            .regex(/^[0-9a-f]{64}$/)
            .optional(),
          notes: z.string().default(""),
        }),
      )
      .min(1)
      .max(20),
  })
  .strict();
export type Manifest = z.infer<typeof manifestSchema>;
export type Mode = "gemini_only" | "clova_gemini";
export type Sample = {
  id: string;
  image: Buffer;
  imageHash: string;
  originalHash: string;
  reference: string;
  referenceHash: string;
  referenceReviewed: boolean;
  info: { width: number; height: number; originalOrientation: number };
};
export type Row = {
  sampleId: string;
  mode: Mode;
  repeat: number;
  status: "ok" | "failed" | "interrupted";
  text?: string;
  uncertain?: { quote: string; note: string }[];
  errorCode?: string;
  latencyMs: number;
  modelVersion?: string | null;
  responseId?: string | null;
  usage?: Usage;
  attempts: number;
};
export type Attempt = {
  provider: "clova" | "gemini";
  sampleId: string;
  mode?: Mode;
  repeat?: number;
  status: "started" | "ok" | "failed" | "interrupted";
  startedAt: string;
  endedAt?: string;
  latencyMs?: number;
  errorCode?: string;
  usage?: Usage;
};
export type State = {
  version: 1;
  signature: string;
  createdAt: string;
  model: string;
  promptVersion: string;
  repeats: number;
  imageHashes: Record<string, string>;
  originalHashes: Record<string, string>;
  referenceHashesAtRun: Record<string, string>;
  schedule: { sampleId: string; mode: Mode; repeat: number }[];
  baselines: Record<
    string,
    | { status: "ok"; result: OcrResult; latencyMs: number }
    | { status: "failed"; errorCode: string }
  >;
  rows: Record<string, Row>;
  attempts: Attempt[];
  complete: boolean;
};
export const rowKey = (task: {
  sampleId: string;
  mode: Mode;
  repeat: number;
}) => `${task.sampleId}:${task.mode}:${task.repeat}`;
export function schedule(ids: string[], repeats: number) {
  const result: State["schedule"] = [];
  for (let r = 1; r <= repeats; r++) {
    const rotated = ids.map((_, i) => ids[(i + r - 1) % ids.length]);
    for (const [i, id] of rotated.entries()) {
      const modes: Mode[] =
        (i + r) % 2
          ? ["gemini_only", "clova_gemini"]
          : ["clova_gemini", "gemini_only"];
      for (const mode of modes) result.push({ sampleId: id, mode, repeat: r });
    }
  }
  return result;
}
export async function atomicJson(path: string, value: unknown) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const tmp = path + ".tmp";
  await writeFile(tmp, JSON.stringify(value, null, 2) + "\n", { mode: 0o600 });
  await rename(tmp, path);
}
export async function exists(path: string) {
  return stat(path)
    .then(() => true)
    .catch(() => false);
}
export async function loadManifest(path: string) {
  const m = manifestSchema.parse(JSON.parse(await readFile(path, "utf8")));
  if (new Set(m.samples.map((s) => s.id)).size !== m.samples.length)
    throw new ServiceError("EVAL_DUPLICATE_IDS");
  if (m.samples.length !== m.expectedSamples)
    throw new ServiceError("EVAL_SAMPLE_COUNT_MISMATCH");
  return m;
}
async function resolveImage(base: string, name: string) {
  if (isAbsolute(name) || name.split(/[\\/]/).includes(".."))
    throw new ServiceError("EVAL_INVALID_IMAGE_PATH");
  const exact = resolve(base, name);
  if (extname(name)) {
    if (!(await exists(exact))) throw new ServiceError("EVAL_IMAGE_MISSING");
    return exact;
  }
  const matches = (await readdir(base)).filter(
    (f) =>
      f.replace(/\.(png|jpe?g)$/i, "") === name && /\.(png|jpe?g)$/i.test(f),
  );
  if (matches.length !== 1)
    throw new ServiceError(
      matches.length ? "EVAL_AMBIGUOUS_IMAGE" : "EVAL_IMAGE_MISSING",
    );
  return join(base, matches[0]);
}
export async function loadSamples(
  path: string,
  m: Manifest,
): Promise<Sample[]> {
  const root = dirname(resolve(path)),
    imageRoot = resolve(root, m.imagesDir),
    samples: Sample[] = [];
  for (const item of m.samples) {
    const imagePath = await resolveImage(imageRoot, item.image);
    const size = (await stat(imagePath)).size;
    if (size > 10 * 1024 * 1024) throw new ServiceError("EVAL_FILE_TOO_LARGE");
    const original = await readFile(imagePath);
    const magicPng = original
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const magicJpg =
      original[0] === 255 && original[1] === 216 && original[2] === 255;
    if (!magicPng && !magicJpg) throw new ServiceError("EVAL_JPEG_PNG_ONLY");
    let image: Buffer, info: Sample["info"];
    try {
      const decoder = sharp(original, {
        limitInputPixels: 20_000_000,
        failOn: "warning",
      });
      const meta = await decoder.metadata();
      if (!meta.width || !meta.height || (meta.pages ?? 1) > 1)
        throw new Error();
      const prepared = await decoder
        .autoOrient()
        .png()
        .toBuffer({ resolveWithObject: true });
      image = prepared.data;
      info = {
        width: prepared.info.width,
        height: prepared.info.height,
        originalOrientation: meta.orientation ?? 1,
      };
    } catch {
      throw new ServiceError("EVAL_INVALID_IMAGE");
    }
    if (image.length > 10 * 1024 * 1024)
      throw new ServiceError("EVAL_PROCESSED_IMAGE_TOO_LARGE");
    const referencePath = resolve(root, item.reference);
    const reference = (await exists(referencePath))
      ? await readFile(referencePath, "utf8")
      : "";
    if (reference.length > 15000)
      throw new ServiceError("EVAL_REFERENCE_TOO_LONG");
    samples.push({
      id: item.id,
      image,
      imageHash: sha(image),
      originalHash: sha(original),
      reference,
      referenceHash: sha(reference),
      referenceReviewed:
        item.referenceReviewed && item.referenceSha256 === sha(reference),
      info,
    });
  }
  if (new Set(samples.map((s) => s.originalHash)).size !== samples.length)
    throw new ServiceError("EVAL_DUPLICATE_IMAGES");
  return samples;
}
export type Settings = {
  geminiKey: string;
  clovaUrl: string;
  clovaSecret: string;
  timeoutMs: number;
  maxAttempts: number;
  maxNetworkAttempts: number;
  intervalMs: number;
  maxOutputTokens: number;
};
export function settings(env: NodeJS.ProcessEnv): Settings {
  const s = z
    .object({
      GEMINI_API_KEY: z.string().min(1),
      CLOVA_INVOKE_URL: z.url(),
      CLOVA_SECRET: z.string().min(1),
      EVAL_TIMEOUT_MS: z.coerce
        .number()
        .int()
        .min(100)
        .max(120000)
        .default(60000),
      EVAL_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(3).default(1),
      EVAL_MAX_NETWORK_ATTEMPTS: z.coerce
        .number()
        .int()
        .min(1)
        .max(500)
        .default(6),
      EVAL_INTERVAL_MS: z.coerce
        .number()
        .int()
        .min(1100)
        .max(60000)
        .default(1200),
      EVAL_MAX_OUTPUT_TOKENS: z.coerce
        .number()
        .int()
        .min(1024)
        .max(16384)
        .default(4096),
    })
    .safeParse({
      ...env,
      GEMINI_API_KEY: env.GEMINI_API_KEY || env.GOOGLE_API_KEY,
    });
  if (!s.success) throw new ServiceError("EVAL_CONFIGURATION_REQUIRED");
  const c = s.data;
  const url = new URL(c.CLOVA_INVOKE_URL);
  if (
    url.protocol !== "https:" ||
    !url.hostname.endsWith(".apigw.ntruss.com") ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !url.pathname.endsWith("/general")
  )
    throw new ServiceError("EVAL_CLOVA_URL_INVALID");
  return {
    geminiKey: c.GEMINI_API_KEY,
    clovaUrl: c.CLOVA_INVOKE_URL,
    clovaSecret: c.CLOVA_SECRET,
    timeoutMs: c.EVAL_TIMEOUT_MS,
    maxAttempts: c.EVAL_MAX_ATTEMPTS,
    maxNetworkAttempts: c.EVAL_MAX_NETWORK_ATTEMPTS,
    intervalMs: c.EVAL_INTERVAL_MS,
    maxOutputTokens: c.EVAL_MAX_OUTPUT_TOKENS,
  };
}
export async function callClova(
  s: Settings,
  image: Buffer,
  id: string,
  fetcher: typeof fetch = fetch,
) {
  try {
    const response = await fetcher(s.clovaUrl, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(s.timeoutMs),
      headers: {
        "Content-Type": "application/json",
        "X-OCR-SECRET": s.clovaSecret,
      },
      body: JSON.stringify({
        version: "V2",
        requestId: randomUUID(),
        timestamp: Date.now(),
        lang: "ko",
        images: [{ format: "png", name: id, data: image.toString("base64") }],
        enableTableDetection: false,
      }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || body?.code)
      throw providerFailure(response.status, String(body?.code ?? ""));
    return normalizeClova(body, id);
  } catch (e) {
    if (e instanceof ServiceError) throw e;
    throw new ServiceError(
      e instanceof Error && ["TimeoutError", "AbortError"].includes(e.name)
        ? "PROVIDER_TIMEOUT"
        : "PROVIDER_NETWORK",
      true,
    );
  }
}
export type Dependencies = {
  clova: (s: Settings, image: Buffer, id: string) => Promise<OcrResult>;
  gemini: typeof callGemini;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
};
const deps: Dependencies = {
  clova: callClova,
  gemini: callGemini,
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  now: () => Date.now(),
};
export function signature(
  m: Manifest,
  samples: Sample[],
  s: Pick<
    Settings,
    "maxOutputTokens" | "timeoutMs" | "maxAttempts" | "clovaUrl"
  >,
) {
  return sha(
    JSON.stringify({
      model: m.model,
      dataset: m.datasetVersion,
      scope: m.scope,
      repeats: m.repeats,
      prompt: PROMPT_VERSION,
      instruction: INSTRUCTION,
      images: samples.map((x) => ({ id: x.id, hash: x.imageHash })),
      config: {
        maxOutputTokens: s.maxOutputTokens,
        timeoutMs: s.timeoutMs,
        maxAttempts: s.maxAttempts,
        clovaEndpointHash: sha(s.clovaUrl),
        generation: generationSettings(m.model, s.maxOutputTokens),
      },
      pipeline: "exif-orient-png-v1",
    }),
  );
}
export async function execute(
  m: Manifest,
  samples: Sample[],
  s: Settings,
  statePath: string,
  progress: (event: Record<string, unknown>) => void,
  override: Partial<Dependencies> = {},
) {
  if (!m.externalProcessingAllowed)
    throw new ServiceError("EVAL_EXTERNAL_PROCESSING_NOT_ENABLED");
  const d = { ...deps, ...override };
  const sig = signature(m, samples, s);
  let state: State;
  if (await exists(statePath)) {
    state = JSON.parse(await readFile(statePath, "utf8"));
    if (state.signature !== sig)
      throw new ServiceError("EVAL_RUN_CONFIGURATION_CHANGED");
  } else {
    state = {
      version: 1,
      signature: sig,
      createdAt: new Date().toISOString(),
      model: m.model,
      promptVersion: PROMPT_VERSION,
      repeats: m.repeats,
      imageHashes: Object.fromEntries(samples.map((x) => [x.id, x.imageHash])),
      originalHashes: Object.fromEntries(
        samples.map((x) => [x.id, x.originalHash]),
      ),
      referenceHashesAtRun: Object.fromEntries(
        samples.map((x) => [x.id, x.referenceHash]),
      ),
      schedule: schedule(
        samples.map((x) => x.id),
        m.repeats,
      ),
      baselines: {},
      rows: {},
      attempts: [],
      complete: false,
    };
  }
  // A response can be billed and lost before its checkpoint. Never silently resend it.
  for (const attempt of state.attempts.filter(
    (a) =>
      a.status === "started" ||
      (a.status === "ok" &&
        (a.provider === "clova"
          ? !state.baselines[a.sampleId]
          : a.mode &&
            a.repeat &&
            !state.rows[
              rowKey({ sampleId: a.sampleId, mode: a.mode, repeat: a.repeat })
            ])),
  )) {
    attempt.status = "interrupted";
    attempt.errorCode = "EVAL_INTERRUPTED_BILLING_UNKNOWN";
    if (attempt.provider === "clova")
      state.baselines[attempt.sampleId] = {
        status: "failed",
        errorCode: attempt.errorCode,
      };
    else if (attempt.mode && attempt.repeat) {
      const task = {
        sampleId: attempt.sampleId,
        mode: attempt.mode,
        repeat: attempt.repeat,
      };
      state.rows[rowKey(task)] = {
        ...task,
        status: "interrupted",
        errorCode: attempt.errorCode,
        latencyMs: 0,
        attempts: 1,
      };
    }
  }
  await atomicJson(statePath, state);
  let lastRequest = 0;
  async function attempt<T>(
    identity: Omit<Attempt, "status" | "startedAt">,
    fn: () => Promise<T>,
    usage: (value: T) => Usage | undefined,
  ): Promise<{ value: T; latencyMs: number; attempts: number }> {
    const start = d.now();
    let actual = 0;
    const prior = state.attempts.filter(
      (a) =>
        a.provider === identity.provider &&
        a.sampleId === identity.sampleId &&
        a.mode === identity.mode &&
        a.repeat === identity.repeat,
    ).length;
    for (let n = prior; n < s.maxAttempts; n++) {
      if (state.attempts.length >= s.maxNetworkAttempts)
        throw new ServiceError("EVAL_CALL_LIMIT_REACHED");
      await d.sleep(Math.max(0, s.intervalMs - (d.now() - lastRequest)));
      lastRequest = d.now();
      actual++;
      const record: Attempt = {
        ...identity,
        status: "started",
        startedAt: new Date().toISOString(),
      };
      state.attempts.push(record);
      await atomicJson(statePath, state);
      const begun = d.now();
      try {
        const value = await fn();
        record.status = "ok";
        record.usage = usage(value);
        record.endedAt = new Date().toISOString();
        record.latencyMs = d.now() - begun;
        await atomicJson(statePath, state);
        return { value, latencyMs: d.now() - start, attempts: actual };
      } catch (e) {
        const failure =
          e instanceof ServiceError
            ? e
            : new ServiceError("EVAL_PROVIDER_ERROR");
        record.status = "failed";
        record.errorCode = failure.code;
        record.usage = e instanceof GeminiCallError ? e.usage : undefined;
        record.endedAt = new Date().toISOString();
        record.latencyMs = d.now() - begun;
        await atomicJson(statePath, state);
        if (!failure.retryable || n + 1 >= s.maxAttempts) throw failure;
        await d.sleep(Math.min(30000, 2000 * 2 ** n));
      }
    }
    throw new ServiceError("EVAL_ATTEMPTS_EXHAUSTED");
  }
  // Freeze one CLOVA draft per photo. Do not re-OCR for every Gemini repetition.
  for (const sample of samples) {
    if (state.baselines[sample.id]) continue;
    try {
      const result = await attempt(
        { provider: "clova", sampleId: sample.id },
        () => d.clova(s, sample.image, sample.id),
        () => undefined,
      );
      state.baselines[sample.id] = {
        status: "ok",
        result: result.value,
        latencyMs: result.latencyMs,
      };
    } catch (e) {
      if (e instanceof ServiceError && e.code === "EVAL_CALL_LIMIT_REACHED")
        throw e;
      state.baselines[sample.id] = {
        status: "failed",
        errorCode: e instanceof ServiceError ? e.code : "EVAL_PROVIDER_ERROR",
      };
    }
    await atomicJson(statePath, state);
    progress({
      stage: "clova",
      sampleId: sample.id,
      status: state.baselines[sample.id].status,
    });
    const baseline = state.baselines[sample.id];
    if (
      baseline.status === "failed" &&
      ["PROVIDER_AUTH", "PROVIDER_CONFIG_OR_INPUT", "PROVIDER_QUOTA"].includes(
        baseline.errorCode,
      )
    )
      throw new ServiceError(baseline.errorCode);
  }
  const sampleMap = new Map(samples.map((x) => [x.id, x]));
  for (const task of state.schedule) {
    if (state.rows[rowKey(task)]) continue;
    const sample = sampleMap.get(task.sampleId)!;
    const baseline = state.baselines[task.sampleId];
    if (task.mode === "clova_gemini" && baseline.status !== "ok") {
      state.rows[rowKey(task)] = {
        ...task,
        status: "failed",
        errorCode: "EVAL_CLOVA_BASELINE_FAILED",
        latencyMs: 0,
        attempts: 0,
      };
      await atomicJson(statePath, state);
      continue;
    }
    try {
      const result = await attempt(
        { provider: "gemini", ...task },
        () =>
          d.gemini(
            {
              model: m.model,
              key: s.geminiKey,
              timeoutMs: s.timeoutMs,
              maxOutputTokens: s.maxOutputTokens,
            },
            sample.image,
            task.mode === "clova_gemini" && baseline.status === "ok"
              ? baseline.result.text
              : undefined,
          ),
        (r) => r.usage,
      );
      state.rows[rowKey(task)] = {
        ...task,
        status: "ok",
        text: result.value.output.text,
        uncertain: result.value.output.uncertain,
        latencyMs: result.latencyMs,
        attempts: result.attempts,
        modelVersion: result.value.modelVersion,
        responseId: result.value.responseId,
        usage: result.value.usage,
      };
    } catch (e) {
      if (e instanceof ServiceError && e.code === "EVAL_CALL_LIMIT_REACHED")
        throw e;
      state.rows[rowKey(task)] = {
        ...task,
        status: "failed",
        errorCode: e instanceof ServiceError ? e.code : "EVAL_PROVIDER_ERROR",
        latencyMs: 0,
        attempts: state.attempts.filter(
          (a) =>
            a.provider === "gemini" &&
            a.sampleId === task.sampleId &&
            a.mode === task.mode &&
            a.repeat === task.repeat,
        ).length,
      };
    }
    await atomicJson(statePath, state);
    progress({
      stage: "gemini",
      ...task,
      status: state.rows[rowKey(task)].status,
    });
    const row = state.rows[rowKey(task)];
    if (
      row.status === "failed" &&
      [
        "GEMINI_AUTH",
        "GEMINI_MODEL_NOT_FOUND",
        "GEMINI_REQUEST_REJECTED",
        "GEMINI_RATE_OR_QUOTA",
      ].includes(row.errorCode ?? "")
    )
      throw new ServiceError(row.errorCode!);
  }
  state.complete = true;
  await atomicJson(statePath, state);
  return state;
}
