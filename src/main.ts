import { createApp } from "./app";
import { loadConfig } from "./config";
async function main() {
  const c = loadConfig();
  const { app } = await createApp(c);
  await app.listen(c.PORT, "0.0.0.0");
  const server = app.getHttpServer();
  server.requestTimeout = 120000;
  server.headersTimeout = 15000;
  server.maxConnections = 100;
}
main().catch(() => {
  console.error("STARTUP_FAILED: check environment and runtime configuration");
  process.exitCode = 1;
});
