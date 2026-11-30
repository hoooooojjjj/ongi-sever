// W-07/W-08/W-09 checks against an owned, disposable Mock Chrome profile.
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { connectBrowser } from "./browser-helpers.mjs";

const browser = await connectBrowser();
const setViewport = (width, height, mobile = false) =>
  browser.call("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile,
  });
const route = async (hash) => {
  await browser.evaluate(`location.hash=${JSON.stringify("#/" + hash)}`);
  await browser.sleep(160);
};

try {
  await setViewport(1440, 900);
  await browser.call("Page.navigate", {
    url: "http://127.0.0.1:5173/dashboard/#/staff/replies/review",
  });
  await browser.waitFor("document.body.innerText.length > 0");
  if (
    await browser.evaluate("document.body.innerText.includes('시연용 로그인')")
  )
    await browser.click("시연용 로그인");
  await browser.waitFor("!!document.querySelector('.reply-review-list')");
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.review-list-metrics section:first-child span')?.textContent.trim()",
    ),
    "재작성 검토",
  );
  const state = JSON.parse(
    await browser.evaluate("localStorage.getItem('ongi.prototype.v1')"),
  );
  assert.equal(
    await browser.evaluate(
      `document.querySelector('.reply-review-list header p').textContent.includes(${JSON.stringify(`답장 ${state.replies.length}통`)})`,
    ),
    true,
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelectorAll('.reply-review-list tbody tr').length",
    ),
    state.replies.filter((r) => r.status === "review").length,
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.reply-review-list tbody tr:first-child .reply-recommendation')?.textContent.trim()",
    ),
    "판독 불가",
  );
  assert.ok(
    await browser.evaluate(
      "document.querySelector('.reply-review-list tbody tr:first-child td small')?.textContent.startsWith('R-')",
    ),
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.reply-review-list tr.analyzing .reply-code')?.disabled",
    ),
    true,
  );
  await browser.screenshot(join(tmpdir(), "ongi-figma-w07-reply.png"));
  await browser.evaluate(
    "document.querySelector('.reply-review-list tr.analyzing .reply-code').click()",
  );
  assert.equal(
    await browser.evaluate("location.hash.endsWith('/replies/review')"),
    true,
  );
  await browser.evaluate(
    "document.querySelector('select[aria-label=\"답장 정렬\"]').value='recent';document.querySelector('select[aria-label=\"답장 정렬\"]').dispatchEvent(new Event('change',{bubbles:true}))",
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.reply-review-list tbody tr:first-child .reply-recommendation')?.textContent.trim()",
    ),
    "판독 불가",
  );
  await browser.evaluate(
    "[...document.querySelectorAll('.design-list-tabs button')].find(button=>button.textContent.includes('처리 완료')).click()",
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelectorAll('.reply-review-list tbody tr').length",
    ),
    state.replies.filter((r) => r.status !== "review").length,
  );
  await browser.evaluate(
    "[...document.querySelectorAll('.design-list-tabs button')].find(button=>button.textContent.includes('확정 필요')).click()",
  );

  const rewrite = state.replies.find(
    (r) => r.status === "review" && r.recommendation === "rewrite",
  );
  assert.ok(rewrite);
  await route(`staff/replies/review/items/${encodeURIComponent(rewrite.id)}`);
  await browser.waitFor("!!document.querySelector('.reply-detail-result')");
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.reply-detail .review-letter-code')?.textContent.startsWith('R-')",
    ),
    true,
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.reply-detail-result strong')?.textContent",
    ),
    "재작성 검토",
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.reply-detail-result p')?.textContent.includes('88%')",
    ),
    true,
  );
  assert.deepEqual(
    await browser.evaluate(
      "[...document.querySelectorAll('.reply-guidelines .reply-guideline > strong')].map(node=>node.textContent.trim())",
    ),
    ["충족", "충족", "충족", "미충족"],
  );
  assert.equal(
    await browser.evaluate(
      "[...document.querySelectorAll('input[name=reply-decision]')].some(input=>input.checked)",
    ),
    false,
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.review-classification > button')?.disabled",
    ),
    true,
  );
  assert.ok(
    await browser.evaluate(
      "!!document.querySelector('.review-document mark.evidence-highlight')",
    ),
  );
  await setViewport(1440, 911);
  await browser.screenshot(join(tmpdir(), "ongi-figma-w08-reply.png"));
  await browser.click("촬영본");
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.document-canvas img')?.complete",
    ),
    true,
  );
  await browser.click("원 고민 편지 보기");
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.document-canvas img')?.complete",
    ),
    true,
  );
  await setViewport(390, 844, true);
  await browser.sleep(150);
  assert.ok(
    await browser.evaluate(
      "document.documentElement.scrollWidth <= innerWidth + 1",
    ),
  );

  const unreadable = state.replies.find(
    (r) => r.status === "review" && r.recommendation === "unreadable",
  );
  assert.ok(unreadable);
  await route(
    `staff/replies/review/items/${encodeURIComponent(unreadable.id)}`,
  );
  await browser.waitFor("!!document.querySelector('.reply-detail-unreadable')");
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.reply-detail-result') === null",
    ),
    true,
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelectorAll('.reply-guidelines.manual input[type=checkbox]').length",
    ),
    4,
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.review-classification > button')?.disabled",
    ),
    true,
  );
  assert.ok(
    await browser.evaluate(
      "document.documentElement.scrollWidth <= innerWidth + 1",
    ),
  );
  await setViewport(1440, 950);
  await browser.sleep(150);
  await browser.screenshot(join(tmpdir(), "ongi-figma-w09-reply.png"));
  await browser.evaluate(
    "document.querySelectorAll('.reply-guidelines.manual input[type=checkbox]').forEach(input=>input.click())",
  );
  await browser.evaluate(
    "document.querySelector('input[name=reply-decision][value=pass]').click()",
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.review-classification > button')?.disabled",
    ),
    false,
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.review-classification > button')?.textContent.trim()",
    ),
    "처리 확정",
  );
  await browser.evaluate(
    "document.querySelector('.review-classification > button').click()",
  );
  await browser.waitFor(
    "!!document.querySelector('dialog.reply-result-dialog[open]')",
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.reply-result-copy h2')?.textContent",
    ),
    "통과가 확정됐어요",
  );
  assert.ok(
    await browser.evaluate(
      "document.querySelector('.reply-result-icon')?.naturalWidth === 48",
    ),
  );
  assert.equal(
    await browser.evaluate(
      "JSON.parse(localStorage.getItem('ongi.prototype.v1')).replies.find(r=>r.id===" +
        JSON.stringify(unreadable.id) +
        ").status",
    ),
    "shipping",
  );
  await browser.screenshot(join(tmpdir(), "ongi-figma-w103-pass.png"));

  await route(`staff/replies/review/items/${encodeURIComponent(rewrite.id)}`);
  await browser.waitFor("!!document.querySelector('.reply-detail-result')");
  await browser.evaluate(
    "document.querySelector('input[name=reply-decision][value=revision]').click()",
  );
  await browser.click("처리 확정");
  await browser.waitFor(
    "!!document.querySelector('.reply-action-dialog[open]')",
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.reply-action-dialog button.primary')?.disabled",
    ),
    true,
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelectorAll('.reply-action-dialog input[type=checkbox]').length",
    ),
    0,
  );
  await browser.screenshot(join(tmpdir(), "ongi-figma-w10-revision-input.png"));
  await setViewport(390, 844, true);
  assert.ok(
    await browser.evaluate(
      "document.documentElement.scrollWidth <= innerWidth + 1",
    ),
  );
  await setViewport(1440, 911);
  await browser.input(
    ".reply-action-dialog textarea",
    "회신 주소를 적은 뒤 해당 장을 다시 촬영해 주세요.",
  );
  await browser.click("수정 요청 보내기");
  await browser.waitFor(
    "!!document.querySelector('.reply-result-dialog[open]')",
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.reply-result-copy h2')?.textContent",
    ),
    "수정 요청이 확정됐어요",
  );
  const revised = JSON.parse(
    await browser.evaluate("localStorage.getItem('ongi.prototype.v1')"),
  ).replies.find((r) => r.id === rewrite.id);
  assert.equal(revised.status, "revision");
  assert.equal(
    revised.message,
    "회신 주소를 적은 뒤 해당 장을 다시 촬영해 주세요.",
  );
  await browser.screenshot(join(tmpdir(), "ongi-figma-w101-revision.png"));
  await browser.click("다음 답장 검수하기 →");
  assert.ok(
    await browser.evaluate(
      "location.hash.startsWith('#/staff/replies/review/items/')",
    ),
  );

  const passCandidate = state.replies.find(
    (r) => r.status === "review" && r.recommendation === "pass",
  );
  assert.ok(passCandidate);
  await route(
    `staff/replies/review/items/${encodeURIComponent(passCandidate.id)}`,
  );
  await browser.waitFor("!!document.querySelector('.review-classification')");
  assert.deepEqual(
    await browser.evaluate(
      "[...document.querySelectorAll('.reply-guidelines .reply-guideline > strong')].map(node=>node.textContent.trim())",
    ),
    ["충족", "충족", "충족", "충족"],
  );
  await browser.evaluate(
    "document.querySelector('input[name=reply-decision][value=reject]').click()",
  );
  await browser.click("처리 확정");
  await browser.waitFor(
    "!!document.querySelector('.reply-result-dialog[open]')",
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.reply-result-copy h2')?.textContent",
    ),
    "반려가 확정됐어요",
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.reply-action-dialog') === null",
    ),
    true,
  );
  const rejectedState = JSON.parse(
    await browser.evaluate("localStorage.getItem('ongi.prototype.v1')"),
  );
  assert.equal(
    rejectedState.replies.find((r) => r.id === passCandidate.id).status,
    "rejected",
  );
  assert.equal(
    rejectedState.letters.find((l) => l.id === passCandidate.letterId).status,
    "available",
  );
  await browser.screenshot(join(tmpdir(), "ongi-figma-w102-reject.png"));
  await browser.click("목록으로 돌아가기");
  await browser.waitFor("!!document.querySelector('.reply-review-list')");
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(
    browser.requests.filter((url) => /\/v1\//.test(url)),
    [],
  );
  console.log("W-07/W-08/W-09 isolated Mock browser PASS");
} finally {
  browser.close();
}
