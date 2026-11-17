import { loadConfig } from "../../apps/api/src/platform/config";
try {
  const c = loadConfig();
  const missing: string[] = [];
  if (!c.MVP_ENABLED) missing.push("MVP_ENABLED=true");
  if (!c.WORKER_ENABLED) missing.push("WORKER_ENABLED=true");
  if (c.OCR_PROVIDER !== "clova_gemini")
    missing.push("OCR_PROVIDER=clova_gemini");
  for (const k of [
    "REPLY_NECESSITY_MODE",
    "RISK_MODE",
    "REWRITE_MODE",
  ] as const)
    if (c[k] !== "temporary") missing.push(k + "=temporary");
  if (!c.CORS_ALLOWED_ORIGINS.length) missing.push("CORS_ALLOWED_ORIGINS");
  if (c.CORS_ALLOWED_ORIGINS.some((v) => !v.startsWith("https://")))
    missing.push("CORS_ALLOWED_ORIGINS must use HTTPS for deployment");
  if (missing.length)
    throw new Error("Deployment configuration: " + missing.join(", "));
  console.log(
    "Server deployment configuration valid (values hidden; no external calls)",
  );
} catch (e) {
  console.error(e instanceof Error ? e.message : "INVALID_DEPLOYMENT_CONFIG");
  process.exitCode = 1;
}
