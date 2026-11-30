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
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(
    browser.requests.filter((url) => /\/v1\//.test(url)),
    [],
  );
  console.log(
    "W-02-1 completed letters PASS: sorting, held reason, region, detail, resume, mobile",
  );
} finally {
  browser.close();
}
