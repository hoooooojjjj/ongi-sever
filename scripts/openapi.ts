import { format } from "prettier";
import { readFileSync, writeFileSync } from "node:fs";
import { createApp } from "../apps/api/src/app";
import { loadConfig } from "../apps/api/src/platform/config";
async function main() {
  const c = loadConfig({
    API_KEYS: JSON.stringify({ docs: "documentation-only-synthetic-key-000" }),
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "not-a-real-key",
    WORKER_ENABLED: "false",
    ANALYSIS_WORKER_ENABLED: "false",
    OCR_PROVIDER: "mock",
  });
  const { app, doc } = await createApp(c, { logger: false });
  try {
    const output = await format(JSON.stringify(doc), { parser: "json" });
    const path = new URL("../docs/openapi.json", import.meta.url);
    if (process.argv.includes("--check")) {
      if (readFileSync(path, "utf8") !== output)
        throw new Error(
          "API 문서가 오래됐습니다. npm run docs:sync 후 변경을 커밋하세요.",
        );
    } else writeFileSync(path, output);
  } finally {
    await app.close();
  }
}
main().catch((error) => {
  console.error(
    error instanceof Error ? error.message : "OPENAPI_GENERATION_FAILED",
  );
  process.exitCode = 1;
});
