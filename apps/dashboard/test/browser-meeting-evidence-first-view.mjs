// Run against an isolated Mock Chrome profile with CDP on port 9227.
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { connectBrowser } from "./browser-helpers.mjs";

const browser = await connectBrowser();
try {
  await browser.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await browser.call("Page.navigate", {
    url: "http://127.0.0.1:5173/dashboard/#/staff/meetings",
  });
  await browser.waitFor("!!document.querySelector('#root')");
  if (
    await browser.evaluate("document.body.innerText.includes('시연용 로그인')")
  )
    await browser.click("시연용 로그인");
  await browser.waitFor(
    "!!document.querySelector('.meeting-agenda-table tbody tr')",
  );
  await browser.evaluate(
    "document.querySelector('.meeting-agenda-table tbody tr').click()",
  );
  await browser.waitFor("!!document.querySelector('.meeting-item-detail')");
  await browser.waitFor(
    "!!document.querySelector('.meeting-item-detail .document-analysis-note')",
  );
  assert.ok(
    await browser.evaluate(
      "document.querySelectorAll('.meeting-item-detail mark.evidence-highlight').length > 0",
    ),
    "The first meeting view should show linked evidence in the OCR text",
  );
  assert.ok(
    await browser.evaluate(
      "document.querySelector('.meeting-item-detail .document-analysis-note .document-evidence-badge')?.textContent === '근거 1'",
    ),
  );
  await browser.screenshot(
    join(tmpdir(), "ongi-meeting-evidence-first-view.png"),
  );
  await browser.click("원본 사본");
  assert.ok(
    await browser.evaluate(
      "!!document.querySelector('.meeting-item-detail .document-canvas img[src]')",
    ),
    "The original copy must remain available",
  );
  assert.equal(browser.errors.length, 0);
  console.log("meeting first-view evidence and original copy: passed");
} finally {
  browser.close();
}
