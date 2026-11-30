// W-02-1 in a private Mock Chrome profile. No shared demo data or API calls.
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
    url: "http://127.0.0.1:5173/dashboard/#/staff/letters/records",
  });
  await browser.waitFor("document.body.innerText.length > 0");
  if (
    await browser.evaluate("document.body.innerText.includes('시연용 로그인')")
  )
    await browser.click("시연용 로그인");
  await browser.waitFor("!!document.querySelector('.completed-letter-page')");

  const saved = await browser.evaluate(`(()=>{
    const key='ongi.prototype.v1';
    const state=JSON.parse(localStorage.getItem(key));
    const completed=state.letters.find(letter=>letter.decision==='normal');
    const held=state.letters.find(letter=>letter.status==='pending');
    if(!completed||!held)throw Error('Mock fixture is missing completed or pending letters');
    state.folders.push({...state.folders[0],id:'F-COMPLETED-ALT',region:'대전',volunteer:'합성 수거자'});
    state.folders.push({...state.folders[0],id:'F-COMPLETED-EMPTY',region:'부산',volunteer:'합성 수거자'});
    completed.folderId='F-COMPLETED-ALT';
    completed.region='대전';
    held.status='held';
    held.holdReason='원본 판독 확인 필요';
    held.heldAt=new Date().toISOString();
    held.history.push({at:held.heldAt,actor:'시연 직원',action:'직원 분류: hold',note:held.holdReason});
    localStorage.setItem(key,JSON.stringify(state));
    location.reload();
    return {heldId:held.id,heldAt:held.heldAt};
  })()`);
  await browser.waitFor("!!document.querySelector('.completed-letter-table')");
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.completed-letter-table tbody tr:first-child .completed-letter-result')?.textContent.trim()",
    ),
    "보류",
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.completed-letter-table tbody tr:first-child .completed-letter-date')?.title",
    ),
    saved.heldAt,
  );
  assert.match(
    await browser.evaluate(
      "document.querySelector('.completed-letter-table tbody tr:first-child .completed-letter-destination')?.textContent",
    ),
    /분류 대기 · 사유: 원본 판독 확인 필요/,
  );

  await browser.input(".completed-letter-header select", "대전");
  assert.equal(
    await browser.evaluate(
      "document.querySelectorAll('.completed-letter-table tbody tr').length",
    ),
    1,
  );
  await browser.input(".completed-letter-header select", "부산");
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.completed-letter-empty')?.textContent.trim()",
    ),
    "분류 기록이 없습니다.",
  );
  await browser.input(".completed-letter-header select", "");
  await browser.screenshot(
    join(tmpdir(), "ongi-figma-w021-completed-records.png"),
  );
  await browser.call("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await browser.sleep(150);
  assert.ok(
    await browser.evaluate(
      "document.documentElement.scrollWidth <= innerWidth + 1",
    ),
  );
  await browser.screenshot(
    join(tmpdir(), "ongi-figma-w021-completed-mobile.png"),
  );
  await browser.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });

  await browser.evaluate(
    "document.querySelector('.completed-letter-table tbody tr:first-child').click()",
  );
  await browser.waitFor("location.hash.includes('/records/letters/')");
  assert.ok(
    await browser.evaluate(
      "document.body.innerText.includes('보류 해제 · 검토 재개')",
    ),
  );
  await browser.click("보류 해제 · 검토 재개");
  await browser.waitFor("location.hash.includes('/letters/review/')");
  const resumed = await browser.evaluate(
    `JSON.parse(localStorage.getItem('ongi.prototype.v1')).letters.find(letter=>letter.id===${JSON.stringify(saved.heldId)})`,
  );
  assert.equal(resumed.status, "pending");
  assert.ok(resumed.history.some((item) => item.action === "직원 분류: hold"));

  const decisions = await browser.evaluate(`(()=>{
    const key='ongi.prototype.v1';
    const state=JSON.parse(localStorage.getItem(key));
    const source=state.letters.find(letter=>letter.decision==='normal');
    const risk={...structuredClone(source),id:'L-COMPLETED-RISK-ROUTE',decision:'risk',status:'meeting',analysis:{...source.analysis,kind:'normal',confidence:76}};
    const normal={...structuredClone(source),id:'L-COMPLETED-NORMAL-ROUTE',decision:'normal',status:'available',analysis:{...source.analysis,kind:'risk'}};
    risk.history.push({at:new Date().toISOString(),actor:'시연 직원',action:'직원 분류: risk',note:''});
    normal.history.push({at:new Date().toISOString(),actor:'시연 직원',action:'직원 분류: normal',note:''});
    state.letters.push(risk,normal);
    localStorage.setItem(key,JSON.stringify(state));
    location.reload();
    return {riskId:risk.id,normalId:normal.id};
  })()`);
  await browser.waitFor("document.body.innerText.length > 0");
  await browser.call("Page.navigate", {
    url: `http://127.0.0.1:5173/dashboard/#/staff/letters/records/letters/${decisions.riskId}`,
  });
  await browser.waitFor("!!document.querySelector('.review-form')");
  assert.equal(
    await browser.evaluate(
      "document.querySelector('input[name=decision][value=risk]')?.checked",
    ),
    true,
  );
  assert.equal(
    await browser.evaluate("document.querySelector('.review-form')?.disabled"),
    true,
  );
  assert.match(
    await browser.evaluate(
      "document.querySelector('.review-final-decision')?.textContent",
    ),
    /직원 최종 분류\s*고위험군 회의 필요/,
  );
  assert.equal(
    await browser.evaluate("!!document.querySelector('.review-actions')"),
    false,
  );
  assert.match(
    await browser.evaluate(
      "document.querySelector('.review-confidence')?.textContent",
    ),
    /고위험 가능성 낮음 · 신뢰도 76%/,
  );
  await browser.call("Page.navigate", {
    url: `http://127.0.0.1:5173/dashboard/#/staff/letters/records/letters/${decisions.normalId}`,
  });
  await browser.waitFor("!!document.querySelector('.review-form')");
  assert.equal(
    await browser.evaluate(
      "document.querySelector('input[name=decision][value=normal]')?.checked",
    ),
    true,
  );
  assert.equal(
    await browser.evaluate("document.querySelector('.review-form')?.disabled"),
    true,
  );
  assert.match(
    await browser.evaluate(
      "document.querySelector('.review-final-decision')?.textContent",
    ),
    /직원 최종 분류\s*일반 편지/,
  );
  assert.equal(
    await browser.evaluate("!!document.querySelector('.review-actions')"),
    false,
  );
  assert.equal(
    await browser.evaluate(
      "getComputedStyle(document.querySelector('input[name=decision][value=normal]').closest('label')).borderTopColor",
    ),
    "rgb(25, 158, 86)",
  );
  assert.match(
    await browser.evaluate(
      "document.querySelector('.review-confidence')?.textContent",
    ),
    /고위험 가능성 높음 · 신뢰도 미제공/,
  );
  await browser.call("Page.navigate", {
    url: "http://127.0.0.1:5173/dashboard/#/staff/letters/records",
  });
  await browser.waitFor("!!document.querySelector('.completed-letter-table')");
  await browser.evaluate(`Array.from(document.querySelectorAll('.completed-letter-table tbody tr'))
    .find(row=>row.querySelector('.completed-letter-destination')?.textContent.includes('회의 안건으로 이동')).click()`);
  await browser.waitFor("location.hash.includes('/staff/meetings/items/')");
  assert.equal(
    await browser.evaluate("location.hash.endsWith('/from/records')"),
    true,
  );
  assert.ok(
    await browser.evaluate("!!document.querySelector('.meeting-item-detail')"),
  );
  await browser.click("목록으로");
  await browser.waitFor("location.hash==='#/staff/letters/records'");
  assert.ok(
    await browser.evaluate(
      "!!document.querySelector('.completed-letter-table')",
    ),
  );
  await browser.call("Page.navigate", {
    url: `http://127.0.0.1:5173/dashboard/#/staff/meetings/items/${decisions.riskId}`,
  });
  await browser.waitFor("!!document.querySelector('.meeting-item-detail')");
  await browser.click("목록으로");
  await browser.waitFor("location.hash==='#/staff/meetings'");
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(
    browser.requests.filter((url) => /\/v1\//.test(url)),
    [],
  );
  console.log(
    "W-02-1 completed letters PASS: sorting, held reason, region, detail, resume, decisions, meeting route, mobile",
  );
} finally {
  browser.close();
}
