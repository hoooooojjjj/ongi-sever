// Run against a fresh isolated Mock Chrome profile; never reuse a demo profile.
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { connectBrowser } from "./browser-helpers.mjs";

const browser = await connectBrowser(Number(process.env.ONGI_CDP_PORT ?? 9261));
async function route(path) {
  await browser.evaluate(`location.hash=${JSON.stringify("#/" + path)}`);
  await browser.sleep(200);
}

try {
  await browser.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await browser.call("Page.navigate", {
    url: "http://127.0.0.1:5173/dashboard/#/staff/letters/all",
  });
  await browser.waitFor("document.body.innerText.length > 0");
  if (
    await browser.evaluate("document.body.innerText.includes('시연용 로그인')")
  )
    await browser.click("시연용 로그인");
  await browser.waitFor("!!document.querySelector('.intake-letter-overview')");
  assert.equal(
    await browser.evaluate("document.querySelector('.advanced-filters')"),
    null,
  );
  assert.equal(
    await browser.evaluate("document.querySelector('.intake-search-box')"),
    null,
  );
  await browser.screenshot(join(tmpdir(), "ongi-figma-w02-list-cleanup.png"));

  await route("staff/letters/processing");
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.intake-letter-overview')?.getAttribute('aria-label')",
    ),
    "아직 분류되지 않은 편지",
  );
  await route("staff/letters/records");
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.intake-letter-overview')?.getAttribute('aria-label')",
    ),
    "분류 완료된 편지",
  );
  await route("staff/discards");
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.intake-letter-overview')?.getAttribute('aria-label')",
    ),
    "휴지통",
  );

  await route("staff/replies/review");
  await browser.waitFor("!!document.querySelector('.reply-review-list')");
  assert.equal(
    await browser.evaluate("document.querySelector('.advanced-filters')"),
    null,
  );
  assert.ok(
    (
      await browser.evaluate(
        "document.querySelector('[role=tab][aria-selected=true]')?.textContent",
      )
    ).includes("확정 필요"),
  );
  await route("staff/replies/records");
  assert.equal(
    await browser.evaluate("document.querySelector('h1')?.textContent"),
    "답장 검수",
  );
  assert.ok(
    (
      await browser.evaluate(
        "document.querySelector('[role=tab][aria-selected=true]')?.textContent",
      )
    ).includes("처리 완료"),
  );
  await browser.screenshot(join(tmpdir(), "ongi-figma-w07-list-cleanup.png"));
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(
    browser.requests.filter((url) => /\/v1\//.test(url)),
    [],
  );
  console.log("Figma list entrypoints PASS: W-02/W-07 and legacy routes");
} finally {
  browser.close();
}
