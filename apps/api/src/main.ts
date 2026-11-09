import { createApp } from "./app";
import { loadConfig } from "./platform/config";
import { listen } from "./platform/http-setup";
async function main() {
  const c = loadConfig();
  const { app } = await createApp(c);
  await listen(app, c.PORT);
}
main().catch(() => {
  console.error("STARTUP_FAILED: check environment and runtime configuration");
  process.exitCode = 1;
});
