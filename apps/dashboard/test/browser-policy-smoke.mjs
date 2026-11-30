// Isolated Mock profile only. No API, OCR or AI requests are made.
import assert from "node:assert/strict";
import { connectBrowser } from "./browser-helpers.mjs";

const b = await connectBrowser();
const visit = async (path) => {
  await b.evaluate(`location.hash=${JSON.stringify("#/" + path)}`);
  await b.sleep(250);
};
try {
  await b.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await b.call("Page.navigate", { url: "http://127.0.0.1:5173/dashboard/" });
  await b.waitFor("document.querySelector('main')!==null");
  await b.evaluate("location.hash='#/staff/letters/all';location.reload()");
  await b.sleep(700);
  if (
    await b.evaluate(
      "[...document.querySelectorAll('button')].some(el=>el.textContent.trim()==='시연용 로그인')",
    )
  )
    await b.click("시연용 로그인");
  const state = await b.evaluate(
    "JSON.parse(localStorage.getItem('ongi.prototype.v1'))",
  );
  assert.ok(state?.letters?.length);
  await visit("staff/letters/all");
  await b.waitFor("document.querySelector('.intake-letter-overview')!==null");
  assert.equal(
    await b.evaluate(
      "document.querySelectorAll('.intake-letter-overview input[type=checkbox]').length",
    ),
    0,
  );
  await visit(
    `staff/letters/all/folders/${encodeURIComponent(state.folders[0].id)}`,
  );
  await b.waitFor("document.querySelector('.folder-letters-table')!==null");
  assert.equal(
    await b.evaluate(
      "document.querySelectorAll('.folder-detail-page input[type=checkbox],.folder-detail-page select.folder-classify-dropdown').length",
    ),
    0,
  );
  const reply = state.replies.find(
    (item) =>
      item.status === "review" && item.processing.aiStatus === "completed",
  );
  assert.ok(reply);
  await visit("staff/replies/review");
  await b.waitFor("document.querySelector('main')!==null");
  assert.equal(
    await b.evaluate(
      "document.querySelectorAll('.reply-review-list input[type=checkbox]').length",
    ),
    0,
  );
  await visit(`staff/replies/review/items/${encodeURIComponent(reply.id)}`);
  await b.waitFor(
    "document.querySelector('input[name=reply-decision]')!==null",
  );
  await b.evaluate(
    "document.querySelector('input[name=reply-decision][value=revision]').click()",
  );
  await b.click("수정 요청 확정");
  await b.waitFor(
    "document.querySelector('.reply-action-dialog textarea')!==null",
  );
  assert.equal(
    await b.evaluate(
      "document.querySelectorAll('.reply-action-dialog input[type=checkbox]').length",
    ),
    0,
  );
  assert.equal(
    await b.evaluate(
      "[...document.querySelectorAll('.reply-action-dialog button')].find(el=>el.textContent.trim()==='수정 요청 보내기').disabled",
    ),
    true,
  );
  await b.input(
    ".reply-action-dialog textarea",
    "표현을 더 구체적으로 적어 주세요.",
  );
  assert.equal(
    await b.evaluate(
      "[...document.querySelectorAll('.reply-action-dialog button')].find(el=>el.textContent.trim()==='수정 요청 보내기').disabled",
    ),
    false,
  );
  await b.call("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  assert.equal(
    await b.evaluate("document.documentElement.scrollWidth <= 390"),
    true,
  );
  assert.equal(
    b.requests.some((url) => /\/v1\/dashboard\/mvp\//.test(url)),
    false,
  );
  console.log(
    "PASS: individual-list navigation, free-text revision and 390px Mock layout",
  );
} finally {
  b.close();
}
