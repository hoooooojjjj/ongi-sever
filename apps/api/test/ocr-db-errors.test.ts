import { test } from "node:test";
import assert from "node:assert/strict";
import { ocrDatabaseError } from "../src/modules/ai/supabase";
test("OCR database diagnostics retain operation and SQLSTATE without private error details", () => {
  const error = ocrDatabaseError("ocr_reserve", { code: "23514" });
  assert.equal(error.code, "OCR_DB_OCR_RESERVE_23514");
  assert.equal(error.retryable, false);
  assert.equal(ocrDatabaseError("get_job", { code: "08006" }).retryable, true);
  assert.equal(
    ocrDatabaseError("get_pages", { code: "private error contents" }).code,
    "OCR_DB_GET_PAGES_UNKNOWN",
  );
});
