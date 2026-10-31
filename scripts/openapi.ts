import { format } from "prettier";
import { writeFileSync } from "node:fs";
import { createApp } from "../src/app";
import { loadConfig } from "../src/config";
(async () => {
  const c = loadConfig({
    API_KEYS: JSON.stringify({ docs: "documentation-only-synthetic-key-000" }),
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "not-a-real-key",
    WORKER_ENABLED: "false",
    OCR_PROVIDER: "mock",
  });
  const { app, doc } = await createApp(c, { logger: false });
  writeFileSync(
    "docs/openapi.json",
    await format(JSON.stringify(doc), { parser: "json" }),
  );
  await app.close();
})();
