import "./environment";
import { z } from "zod";
import { integer, loadOcrConfig } from "../modules/ai/ocr/ocr.config";
export function parseOrigins(value: string) {
  return value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean)
    .map((v) => {
      const u = new URL(v);
      if (
        !["http:", "https:"].includes(u.protocol) ||
        u.username ||
        u.password ||
        u.origin !== v
      )
        throw new Error("CORS_ALLOWED_ORIGINS must contain exact origins");
      return u.origin;
    });
}
const jobsSchema = z.object({
  CORS_ALLOWED_ORIGINS: z.string().default("").transform(parseOrigins),
  MVP_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  MVP_STORAGE_BUCKET: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .default("service-private"),
  REWRITE_MODE: z.enum(["disabled", "temporary"]).default("disabled"),
  RISK_MODE: z.enum(["disabled", "temporary"]).default("disabled"),
  RISK_RAG_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  RISK_RAG_EMBEDDING_MODEL: z
    .string()
    .regex(/^(models\/)?[a-z0-9.-]+$/)
    .default("gemini-embedding-001"),
  RISK_RAG_THRESHOLD: z
    .preprocess(
      (v) => (v === undefined || v === "" ? 0.6 : Number(v)),
      z.number().min(0).max(1),
    )
    .default(0.6),
  RISK_RAG_TOP_K: integer(4, 1, 10),
  RISK_RAG_TIMEOUT_MS: integer(5000, 500, 30000),
  REPLY_NECESSITY_MODE: z.enum(["disabled", "temporary"]).default("disabled"),
  ANALYSIS_MODEL: z
    .string()
    .regex(/^gemini-[a-z0-9.-]+$/)
    .optional(),
  SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  STORAGE_BUCKET: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .default("ocr-private"),
  MAX_PAGES: integer(10, 1, 20),
  MAX_TOTAL_PIXELS: integer(50000000),
  WORKER_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  POLL_MS: integer(2000, 100),
  LEASE_SECONDS: integer(120, 90, 3600),
  MAX_ATTEMPTS: integer(3, 1, 10),
  ANALYSIS_WORKER_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  ANALYSIS_TIMEOUT_MS: integer(30000, 10, 60000),
  ANALYSIS_MAX_ATTEMPTS: integer(3, 1, 10),
  RETRY_BASE_SECONDS: integer(10),
  RETENTION_DAYS: integer(7, 1, 3650),
  UPLOAD_GRACE_SECONDS: integer(900, 300, 86400),
});
export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
  const ocr = loadOcrConfig(env);
  const parsed = jobsSchema.safeParse(env);
  if (!parsed.success)
    throw new Error(
      "Invalid environment fields: " +
        parsed.error.issues.map((i) => i.path.join(".")).join(","),
    );
  const c = { ...ocr, ...parsed.data };
  if (
    (c.REPLY_NECESSITY_MODE === "temporary" ||
      c.RISK_MODE === "temporary" ||
      c.REWRITE_MODE === "temporary") &&
    !c.GEMINI_API_KEY
  )
    throw new Error("GEMINI_API_KEY required for temporary analysis");
  if (c.MVP_STORAGE_BUCKET === c.STORAGE_BUCKET)
    throw new Error(
      "MVP_STORAGE_BUCKET must be separate from expiring OCR storage",
    );
  const externalTimeout =
    c.CLOVA_TIMEOUT_MS +
    (c.OCR_PROVIDER === "clova_gemini" ? c.GEMINI_TIMEOUT_MS : 0);
  if (
    c.OCR_PROVIDER !== "mock" &&
    c.LEASE_SECONDS * 1000 < externalTimeout + 15000
  )
    throw new Error(
      "LEASE_SECONDS must cover CLOVA + Gemini timeouts plus 15 seconds",
    );
  if (c.LEASE_SECONDS * 1000 < c.ANALYSIS_TIMEOUT_MS + 15000)
    throw new Error(
      "LEASE_SECONDS must cover analysis timeout plus 15 seconds",
    );
  return c;
}
export type Config = ReturnType<typeof loadConfig>;
