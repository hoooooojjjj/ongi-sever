import { OcrConfig } from "../ocr.config";
import { OcrProvider } from "../ocr.types";
import { ClovaOcrProvider } from "./clova.provider";
import { ClovaGeminiOcrProvider } from "./combined.provider";
import { MockOcrProvider } from "./mock.provider";
export function createOcrProvider(
  c: OcrConfig,
  fetcher: typeof fetch = fetch,
): OcrProvider {
  if (c.OCR_PROVIDER === "mock") return new MockOcrProvider();
  if (c.OCR_PROVIDER === "clova") return new ClovaOcrProvider(c, fetcher);
  return new ClovaGeminiOcrProvider(c, fetcher);
}
