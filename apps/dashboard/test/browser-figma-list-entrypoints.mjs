// Run against a fresh isolated Mock Chrome profile; never reuse a demo profile.
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { connectBrowser } from "./browser-helpers.mjs";

const browser = await connectBrowser();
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
  assert.ok(
    await browser.evaluate(
      "document.querySelector('.intake-letter-table tbody tr td:first-child strong')?.textContent.includes('주소 추출 중..')",
    ),
  );
  assert.ok(
    await browser.evaluate(
      "document.querySelector('.intake-letter-table tbody tr td:first-child small')?.textContent.startsWith('W-')",
    ),
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.intake-letter-sort button.active')?.textContent.trim()",
    ),
    "중요도 순",
  );
  await browser.click("오래된 순");
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.intake-letter-sort button.active')?.textContent.trim()",
    ),
    "오래된 순",
  );
  await browser.click("중요도 순");
  assert.equal(
    await browser.evaluate(
      "getComputedStyle(document.querySelector('.intake-page-header .header-subtitle')).display",
    ),
    "none",
  );
  assert.ok(
    await browser.evaluate(
      "[...document.querySelectorAll('.intake-select-region option')].some(option=>option.textContent.includes('· 시연 봉사자'))",
    ),
  );
  const collectorValue = await browser.evaluate(
    "[...document.querySelectorAll('.intake-select-region option')].find(option=>option.textContent.includes('· 시연 봉사자')).value",
  );
  await browser.input(".intake-select-region", collectorValue);
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.intake-select-region').value",
    ),
    collectorValue,
  );
  await browser.input(".intake-select-region", "");
  await browser.evaluate(
    "document.querySelector('.intake-letter-table tbody tr').click()",
  );
  await browser.waitFor("location.hash.includes('/letters/')");
  await route("staff/letters/all");
  assert.equal(
    await browser.evaluate("document.querySelector('.advanced-filters')"),
    null,
  );
  assert.equal(
    await browser.evaluate("document.querySelector('.intake-search-box')"),
    null,
  );
  await browser.screenshot(join(tmpdir(), "ongi-figma-w02-list-cleanup.png"));
  await browser.call("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await browser.sleep(200);
  assert.ok(
    await browser.evaluate(
      "document.documentElement.scrollWidth <= window.innerWidth + 1",
    ),
  );
  await browser.screenshot(join(tmpdir(), "ongi-figma-w02-list-mobile.png"));
  await browser.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await browser.evaluate(`(()=>{
    const key='ongi.prototype.v1';
    const state=JSON.parse(localStorage.getItem(key));
    const letter=state.letters.find(item=>item.status==='pending');
    letter.processing={...letter.processing,ocrStatus:'completed',aiStatus:'processing',aiStartedAt:Date.now()-1000,aiFinishedAt:Date.now()+60000};
    localStorage.setItem(key,JSON.stringify(state));
    location.reload();
  })()`);
  await browser.waitFor(
    "!!document.querySelector('.intake-letter-table tr.analyzing')",
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.intake-letter-table tr.analyzing').getAttribute('aria-disabled')",
    ),
    "true",
  );
  assert.equal(
    await browser.evaluate(
      "(()=>{const before=location.hash;document.querySelector('.intake-letter-table tr.analyzing').click();return location.hash===before})()",
    ),
    true,
  );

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
      "document.querySelector('.completed-letter-page')?.getAttribute('aria-label')",
    ),
    "분류 완료된 편지",
  );
  assert.ok(
    await browser.evaluate(
      "document.querySelector('.completed-letter-table')?.textContent.includes('우체부 앱에 등록')",
    ),
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.letter-archive-tabs .active')?.textContent.trim()",
    ),
    "처리 완료",
  );
  await browser.screenshot(join(tmpdir(), "ongi-figma-w021-completed.png"));
  await browser.evaluate(
    "document.querySelector('.completed-letter-table tbody tr').click()",
  );
  await browser.waitFor("location.hash.includes('/records/letters/')");
  await browser.click("목록으로");
  await browser.waitFor("!!document.querySelector('.completed-letter-page')");
  await browser.evaluate(`(()=>{
    const key='ongi.prototype.v1';
    const state=JSON.parse(localStorage.getItem(key));
    const letter=state.letters.find(item=>item.status==='pending');
    if(!letter)throw new Error('No isolated Mock letter for trash');
    sessionStorage.setItem('testTrashId',letter.id);
    sessionStorage.setItem('testTrashText',letter.text.split('\\n')[0]);
    letter.status='discarded';letter.decision='discard';
    letter.discardedAt=new Date(Date.now()-2*86400000).toISOString();
    letter.memo='광고 · 무관한 내용';
    localStorage.setItem(key,JSON.stringify(state));
    location.reload();
  })()`);
  await browser.waitFor("!!document.querySelector('.completed-letter-page')");
  await browser.click("휴지통");
  await browser.waitFor("location.hash.includes('/discards')");
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.trash-letter-page')?.getAttribute('aria-label')",
    ),
    "휴지통",
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.letter-archive-tabs .active')?.textContent.trim()",
    ),
    "휴지통",
  );
  assert.ok(
    await browser.evaluate(
      "document.querySelector('.trash-letter-table')?.textContent.includes('광고 · 무관한 내용')",
    ),
  );
  assert.ok(
    await browser.evaluate(
      "(()=>{const days=Number(document.querySelector('.trash-letter-countdown')?.textContent.replace('D-',''));return days>170&&days<190})()",
    ),
  );
  assert.match(
    await browser.evaluate(
      "document.querySelector('.trash-letter-notice')?.textContent",
    ),
    /6개월 동안 보관/,
  );
  await browser.screenshot(join(tmpdir(), "ongi-figma-w022-trash.png"));
  await browser.call("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await browser.sleep(200);
  assert.ok(
    await browser.evaluate(
      "document.documentElement.scrollWidth <= window.innerWidth + 1",
    ),
  );
  await browser.screenshot(join(tmpdir(), "ongi-figma-w022-trash-mobile.png"));
  await browser.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await browser.evaluate(
    "document.querySelector('.trash-letter-table tbody tr').click()",
  );
  await browser.waitFor("location.hash.includes('/discards/letters/')");
  assert.ok(
    await browser.evaluate(
      "document.querySelector('.review-document')?.textContent.includes(sessionStorage.getItem('testTrashText'))",
    ),
  );
  assert.ok(
    await browser.evaluate(
      "!!document.querySelector('.review-final-decision.discard')",
    ),
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('fieldset.review-form')?.disabled && ![...document.querySelectorAll('.review-detail button')].some(button=>button.textContent.trim()==='분류 확정')",
    ),
    true,
  );
  await browser.click("분류 필요 목록으로 복원");
  await browser.waitFor("!!document.querySelector('.trash-letter-page')");
  await browser.waitFor("!document.querySelector('.trash-letter-reason')");
  assert.equal(
    await browser.evaluate(
      "(()=>{const state=JSON.parse(localStorage.getItem('ongi.prototype.v1'));return state.letters.find(item=>item.id===sessionStorage.getItem('testTrashId'))?.status})()",
    ),
    "pending",
  );
  await browser.click("처리 완료");
  await browser.waitFor("location.hash.includes('/records')");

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
