import { createOcrApp } from "./ocr/ocr-app";
import { loadOcrConfig } from "./ocr/ocr.config";
import { listen } from "./http-setup";
async function main() {
  const c = loadOcrConfig();
  const { app } = await createOcrApp(c);
  await listen(app, c.PORT);
}
main().catch(() => {
  console.error("OCR_STARTUP_FAILED: check OCR environment configuration");
  process.exitCode = 1;
});
