import "dotenv/config";
import { z } from "zod";
const integer = (value: number, min = 1, max = 1_000_000_000) =>
  z.coerce.number().int().min(min).max(max).default(value);
const schema = z.object({
  PORT: integer(3000, 1, 65535),
  API_KEYS: z.string(),
  SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  STORAGE_BUCKET: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .default("ocr-private"),
  OCR_PROVIDER: z
    .enum(["mock", "clova", "clova_gemini"])
    .default("clova_gemini"),
  GEMINI_API_KEY: z.string().default(""),
  GEMINI_MODEL: z
    .literal("gemini-3.5-flash-lite")
    .default("gemini-3.5-flash-lite"),
  GEMINI_TIMEOUT_MS: integer(60000, 100, 60000),
  GEMINI_MAX_OUTPUT_TOKENS: integer(4096, 256, 8192),
  CLOVA_INVOKE_URL: z.string().default(""),
  CLOVA_SECRET: z.string().default(""),
  CLOVA_TIMEOUT_MS: integer(30000, 100, 60000),
  MAX_FILE_BYTES: integer(10485760, 1, 10485760),
  MAX_PAGES: integer(10, 1, 20),
  MAX_IMAGE_PIXELS: integer(20000000),
  MAX_TOTAL_PIXELS: integer(50000000),
  MAX_OCR_BYTES: integer(10485760, 1, 10485760),
  MIN_SHORT_EDGE: integer(600),
  BLUR_VARIANCE_THRESHOLD: z.coerce.number().min(0).default(60),
  EXPOSURE_FRACTION: z.coerce.number().min(0.5).max(1).default(0.98),
  WORKER_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  POLL_MS: integer(2000, 100),
  LEASE_SECONDS: integer(120, 90, 3600),
  MAX_ATTEMPTS: integer(3, 1, 10),
  RETRY_BASE_SECONDS: integer(10),
  PROVIDER_MIN_INTERVAL_MS: integer(1100, 1000),
  RETENTION_DAYS: integer(7, 1, 3650),
  UPLOAD_GRACE_SECONDS: integer(900, 300, 86400),
});
export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
  const parsed = schema.safeParse(env);
  if (!parsed.success)
    throw new Error(
      "Invalid environment fields: " +
        parsed.error.issues.map((i) => i.path.join(".")).join(","),
    );
  const c = parsed.data;
  let keys: Record<string, string>;
  try {
    keys = z
      .record(z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/), z.string().min(32))
      .parse(JSON.parse(c.API_KEYS));
  } catch {
    throw new Error("Invalid API_KEYS: expected principal-to-secret JSON");
  }
  if (
    !Object.keys(keys).length ||
    new Set(Object.values(keys)).size !== Object.keys(keys).length
  )
    throw new Error("API_KEYS must be nonempty and unique");
  if (c.OCR_PROVIDER !== "mock") {
    let u: URL;
    try {
      u = new URL(c.CLOVA_INVOKE_URL);
    } catch {
      throw new Error("Invalid CLOVA_INVOKE_URL");
    }
    if (
      u.protocol !== "https:" ||
      !u.hostname.endsWith(".apigw.ntruss.com") ||
      u.username ||
      u.password ||
      u.search ||
      u.hash ||
      !u.pathname.endsWith("/general") ||
      !c.CLOVA_SECRET
    )
      throw new Error("CLOVA General OCR HTTPS invoke URL and secret required");
  }
  if (c.OCR_PROVIDER === "clova_gemini") {
    if (!c.GEMINI_API_KEY.trim())
      throw new Error("GEMINI_API_KEY required for clova_gemini");
    if (
      c.LEASE_SECONDS * 1000 <
      c.CLOVA_TIMEOUT_MS + c.GEMINI_TIMEOUT_MS + 15000
    )
      throw new Error(
        "LEASE_SECONDS must cover CLOVA + Gemini timeouts plus 15 seconds",
      );
  }
  return { ...c, keys };
}
export type Config = ReturnType<typeof loadConfig>;
