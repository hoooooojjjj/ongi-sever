// W-06 and W-06-4 in a dedicated Mock Chrome profile.
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectBrowser } from "./browser-helpers.mjs";

const browser = await connectBrowser();
const storageKey = "ongi.prototype.v1";
const desktop = join(tmpdir(), "ongi-w06-feedback-desktop.png");
const detailDesktop = join(tmpdir(), "ongi-w06-1-feedback-desktop.png");
const resultDesktop = join(tmpdir(), "ongi-w06-3-feedback-desktop.png");
const relatedDesktop = join(tmpdir(), "ongi-w06-1-related-records.png");
const evidenceDesktop = join(tmpdir(), "ongi-w06-1-evidence.png");
const completedDesktop = join(tmpdir(), "ongi-w06-4-feedback-desktop.png");
const mobile = join(tmpdir(), "ongi-w06-feedback-mobile.png");
const dimensions = async (width) =>
  browser.call("Emulation.setDeviceMetricsOverride", {
    width,
    height: 900,
    deviceScaleFactor: 1,
    mobile: width < 700,
  });
async function login() {
  if (
    await browser.evaluate("document.body.innerText.includes('시연용 로그인')")
  )
    await browser.click("시연용 로그인");
}
async function restore(fixture, hash = "staff/meetings") {
  await browser.evaluate(
    `(()=>{localStorage.setItem(${JSON.stringify(storageKey)},${JSON.stringify(JSON.stringify(fixture))});location.hash='#/${hash}';location.reload()})()`,
  );
  await login();
}

try {
  await browser.call("Page.navigate", {
    url: "http://127.0.0.1:5173/dashboard/#/staff/meetings",
  });
  await browser.waitFor("!!document.querySelector('#root')");
  await dimensions(1440);
  await login();
  await browser.waitFor(
    `!!localStorage.getItem(${JSON.stringify(storageKey)})`,
  );
  const baseline = JSON.parse(
    await browser.evaluate(
      `(()=>{const key='ongi.w06.index.baseline';const saved=sessionStorage.getItem(key);if(saved)return saved;const initial=localStorage.getItem(${JSON.stringify(storageKey)});sessionStorage.setItem(key,initial);return initial})()`,
    ),
  );
  const fixture = structuredClone(baseline);
  const extra = fixture.letters
    .filter((item) => item.status === "pending")
    .slice(0, 2);
  assert.equal(extra.length, 2);
  extra[0].senderAddress = "서울 가상구 입력확인로 12";
  extra.forEach((item, index) => {
    item.status = "meeting";
    item.decision = "risk";
    item.round = index === 0 ? 2 : 1;
    item.history.push({
      at: item.receivedAt,
      actor: "시연 직원",
      action: "직원 분류: risk",
      note: "합성 테스트",
    });
  });
  const related = fixture.letters.find((item) => item.status === "available");
  assert.ok(related);
  extra[0].keywords = ["학교생활", "친구"];
  related.keywords = ["학교생활", "친구"];
  fixture.meetings.push({
    id: "M-RELATED-TEST",
    startedAt: "2026-11-20T00:00:00Z",
    finishedAt: "2026-11-20T01:00:00Z",
    letterIds: [related.id],
    rounds: { [related.id]: 1 },
    decisions: {
      [related.id]: {
        action: "일반 편지로 전환",
        assignee: "시연 담당자",
        memo: "합성 과거 회의",
        reason: "",
        todo: "",
      },
    },
  });
  await restore(fixture);
  await browser.waitFor("!!document.querySelector('.meeting-agenda-table')");
  assert.equal(
    await browser.evaluate(
      "document.body.innerText.includes('회의 시작 · 안건')",
    ),
    false,
  );
  assert.equal(
    await browser.evaluate(
      "!!document.querySelector('.meeting-filter-details')",
    ),
    false,
  );
  const rows = await browser.evaluate(
    "[...document.querySelectorAll('.meeting-agenda-table tbody tr')].map(row=>({id:row.dataset.letterId,title:row.querySelector('strong')?.textContent,code:row.querySelector('small')?.textContent,repeat:row.classList.contains('meeting-agenda-repeat')}))",
  );
  assert.equal(rows[0].id, extra[0].id);
  assert.equal(rows[0].title, extra[0].senderAddress);
  assert.match(rows[0].code, /^W-서울가상구입력확인로12-\d{6}·\d{4}$/);
  assert.equal(rows[0].repeat, true);
  assert.ok(rows.length >= 2);
  assert.ok(rows.some((row) => row.title?.includes("주소 추출 중..")));
  const type = await browser.evaluate(
    "(()=>({title:getComputedStyle(document.querySelector('.meeting-list-header h1')).fontSize,body:getComputedStyle(document.querySelector('.meeting-agenda-table td')).fontSize,code:getComputedStyle(document.querySelector('.meeting-agenda-table small')).fontSize}))()",
  );
  assert.deepEqual(type, { title: "32px", body: "18px", code: "16px" });
  await browser.screenshot(desktop);

  await browser.evaluate(
    "document.querySelector('.meeting-agenda-table tbody tr').click()",
  );
  await browser.waitFor("!!document.querySelector('.meeting-item-detail')");
  assert.match(
    await browser.evaluate("location.hash"),
    /staff\/meetings\/items\//,
  );
  assert.equal(
    await browser.evaluate(
      "!!document.querySelector('.meeting-item-detail .review-history')",
    ),
    false,
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelectorAll('.meeting-action-options input[type=radio]').length",
    ),
    4,
  );
  assert.equal(
    await browser.evaluate(
      "getComputedStyle(document.querySelector('.meeting-item-detail')).backgroundColor",
    ),
    "rgb(255, 255, 255)",
  );
  await browser.screenshot(detailDesktop);
  assert.ok(
    await browser.evaluate(
      "document.querySelector('.meeting-related').innerText.includes('공통 태그: 학교생활, 친구')",
    ),
  );
  await browser.evaluate(
    "document.querySelector('.meeting-related').scrollIntoView()",
  );
  await browser.screenshot(relatedDesktop);
  await dimensions(390);
  assert.ok(
    await browser.evaluate(
      "document.documentElement.scrollWidth <= innerWidth + 1",
    ),
  );
  await dimensions(1440);
  await browser.evaluate(
    "document.querySelector('.meeting-related button').click()",
  );
  await browser.waitFor("!!document.querySelector('.meeting-decision-record')");
  assert.match(
    await browser.evaluate("location.hash"),
    /staff\/meetings\/completed\//,
  );
  await browser.evaluate(
    `location.hash='#/staff/meetings/items/${encodeURIComponent(extra[0].id)}'`,
  );
  await browser.waitFor("!!document.querySelector('.meeting-related')");
  await browser.click("텍스트");
  assert.ok(
    await browser.evaluate(
      "document.querySelectorAll('.meeting-item-detail .evidence-highlight').length > 0",
    ),
  );
  assert.ok(
    await browser.evaluate(
      "document.querySelectorAll('.meeting-item-detail .document-analysis-note').length > 0",
    ),
  );
  assert.ok(
    await browser.evaluate(
      "document.querySelector('.meeting-item-detail .document-analysis-note .document-evidence-badge')?.textContent === '근거 1'",
    ),
  );
  await browser.screenshot(evidenceDesktop);
  await browser.evaluate(
    "document.querySelector('.meeting-action-options input[value=\"일반 편지로 전환\"]').click()",
  );
  await browser.input(".meeting-item-detail .field input", "시연 담당자");
  await browser.input(".meeting-item-detail textarea", "회의에서 확인한 메모");
  await browser.click("회의 결과 기록");
  await browser.waitFor("!!document.querySelector('.meeting-result-dialog')");
  assert.ok(
    await browser.evaluate(
      "document.querySelector('.meeting-result-dialog').innerText.includes('일반 편지로 전환')",
    ),
  );
  assert.equal(
    await browser.evaluate(
      "getComputedStyle(document.querySelector('.meeting-result-dialog')).width",
    ),
    "520px",
  );
  await browser.screenshot(resultDesktop);
  await dimensions(390);
  assert.ok(
    await browser.evaluate(
      "document.documentElement.scrollWidth <= innerWidth + 1",
    ),
  );
  await dimensions(1440);
  await browser.click("다음 안건 보기 →");
  await browser.waitFor(
    "!!document.querySelector('.meeting-item-detail') && !document.querySelector('.meeting-result-dialog')",
  );
  await browser.evaluate("location.hash='#/staff/meetings/completed'");
  await browser.waitFor("!!document.querySelector('.meeting-completed-table')");
  let saved = JSON.parse(
    await browser.evaluate(
      `localStorage.getItem(${JSON.stringify(storageKey)})`,
    ),
  );
  assert.equal(
    saved.letters.find((item) => item.id === extra[0].id).status,
    "available",
  );
  assert.equal(
    saved.meetings.filter(
      (item) => item.letterIds.includes(extra[0].id) && item.finishedAt,
    ).length,
    1,
  );
  assert.equal(
    saved.meetings.find((item) => item.letterIds.includes(extra[0].id))
      ?.decisions[extra[0].id].memo,
    "회의에서 확인한 메모",
  );
  assert.ok(
    (
      await browser.evaluate(
        "document.querySelector('.meeting-completed-table').innerText",
      )
    ).includes(extra[0].senderAddress),
  );
  await browser.screenshot(completedDesktop);
  await browser.evaluate(
    "document.querySelector('.meeting-completed-table tbody tr').click()",
  );
  await browser.waitFor("!!document.querySelector('.meeting-decision-record')");
  assert.match(
    await browser.evaluate(
      "document.querySelector('.meeting-decision-record').innerText",
    ),
    /일반 편지로 전환/,
  );
  await browser.click("목록으로");
  await browser.evaluate(
    `location.hash='#/staff/meetings/completed/${encodeURIComponent(extra[0].id)}/from/records'`,
  );
  await browser.waitFor("location.hash.includes('/staff/meetings/completed/')");
  assert.equal(
    await browser.evaluate("location.hash.endsWith('/from/records')"),
    true,
  );
  await browser.click("목록으로");
  await browser.waitFor("location.hash==='#/staff/letters/records'");
  await browser.evaluate("location.hash='#/staff/meetings/completed'");
  await browser.waitFor("!!document.querySelector('.meeting-completed-table')");
  await browser.click(`다음 회의 안건 ${rows.length - 1}`);

  await browser.evaluate(
    `(()=>{const row=[...document.querySelectorAll('.meeting-agenda-table tbody tr')].find(row=>row.dataset.letterId===${JSON.stringify(extra[1].id)});row.click()})()`,
  );
  await browser.waitFor("!!document.querySelector('.meeting-item-detail')");
  await browser.evaluate(
    "document.querySelector('.meeting-action-options input[value=\"재논의\"]').click()",
  );
  await browser.input(".meeting-item-detail .field input", "시연 담당자");
  await browser.click("재논의로 넘기기");
  await browser.waitFor("!!document.querySelector('.meeting-result-dialog')");
  assert.ok(
    await browser.evaluate(
      "document.querySelector('.meeting-result-dialog').innerText.includes('재논의')",
    ),
  );
  await browser.click("회의 안건 목록으로");
  await browser.waitFor("!!document.querySelector('.meeting-agenda-table')");
  saved = JSON.parse(
    await browser.evaluate(
      `localStorage.getItem(${JSON.stringify(storageKey)})`,
    ),
  );
  assert.equal(saved.letters.find((item) => item.id === extra[1].id).round, 2);
  assert.equal(
    saved.letters.find((item) => item.id === extra[1].id).status,
    "meeting",
  );
  assert.ok(
    (
      await browser.evaluate(
        "document.querySelector('.meeting-agenda-table').innerText",
      )
    ).includes("주소 추출 중.."),
  );

  await dimensions(390);
  await browser.screenshot(mobile);
  assert.ok(
    await browser.evaluate(
      "document.documentElement.scrollWidth <= innerWidth + 1",
    ),
  );
  await browser.evaluate(
    `location.hash='#/staff/meetings/items/${encodeURIComponent(extra[1].id)}'`,
  );
  await browser.waitFor("!!document.querySelector('.meeting-item-detail')");
  assert.ok(
    await browser.evaluate(
      "document.documentElement.scrollWidth <= innerWidth + 1",
    ),
  );
  await dimensions(1440);
  await browser.evaluate("location.hash='#/staff/letters/all'");
  await browser.waitFor("!!document.querySelector('.intake-letter-table')");
  await browser.evaluate("location.hash='#/staff/replies/review'");
  await browser.waitFor("!!document.querySelector('.reply-review-list')");
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(
    browser.requests.filter(
      (url) =>
        !url.startsWith("http://127.0.0.1:5173/") &&
        !url.startsWith("data:") &&
        !url.startsWith("https://fonts.googleapis.com/") &&
        !url.startsWith("https://fonts.gstatic.com/"),
    ),
    [],
  );
  console.log("W-06 Mock browser PASS", {
    desktop,
    detailDesktop,
    resultDesktop,
    relatedDesktop,
    evidenceDesktop,
    completedDesktop,
    mobile,
  });
} finally {
  browser.close();
}
