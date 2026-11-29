// W-06 visual and functional check in a dedicated Mock Chrome profile.
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectBrowser } from "./browser-helpers.mjs";

const b = await connectBrowser(Number(process.env.ONGI_CDP_PORT ?? 9250));
const storageKey = "ongi.prototype.v1";
const desktop = join(tmpdir(), "ongi-w06-desktop.png");
const mobile = join(tmpdir(), "ongi-w06-mobile.png");
const letterListDesktop = join(tmpdir(), "ongi-w02-updated-desktop.png");
const letterListMobile = join(tmpdir(), "ongi-w02-updated-mobile.png");
const replyListDesktop = join(tmpdir(), "ongi-w07-updated-desktop.png");

async function loginIfNeeded() {
  if (await b.evaluate("document.body.innerText.includes('시연용 로그인')"))
    await b.click("시연용 로그인");
}

try {
  await b.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await loginIfNeeded();
  const baseline = JSON.parse(
    await b.evaluate(
      `(()=>{const k='ongi.w06.baseline';const raw=sessionStorage.getItem(k)??localStorage.getItem(${JSON.stringify(storageKey)});sessionStorage.setItem(k,raw);return raw})()`,
    ),
  );
  await b.evaluate(
    `(()=>{localStorage.setItem(${JSON.stringify(storageKey)},${JSON.stringify(JSON.stringify(baseline))});location.hash='#/staff/letters/all';location.reload()})()`,
  );
  await loginIfNeeded();
  await b.waitFor("!!document.querySelector('.intake-letter-table')");
  assert.equal(
    await b.evaluate(
      "document.querySelectorAll('.intake-letter-table tbody tr').length",
    ),
    baseline.letters.filter((item) => item.status === "pending").length,
  );
  assert.ok(
    await b.evaluate(
      "[...document.querySelectorAll('.intake-letter-table tbody tr img')].every(img=>img.naturalWidth>0 && img.getBoundingClientRect().width>=16)",
    ),
  );
  assert.equal(
    await b.evaluate("document.body.innerText.includes('접수 폴더 보기')"),
    false,
  );
  await b.screenshot(letterListDesktop);
  await b.evaluate(
    "[...document.querySelectorAll('.intake-letter-links button')].find(item=>item.textContent.includes('분류 완료된 편지')).click()",
  );
  assert.match(await b.evaluate("document.body.innerText"), /분류 완료된 편지/);
  await b.evaluate(
    "[...document.querySelectorAll('.intake-letter-links button')].find(item=>item.textContent.includes('분류 필요 목록')).click()",
  );
  await b.call("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 900,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await b.screenshot(letterListMobile);
  assert.ok(
    await b.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"),
  );
  await b.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  const fixture = structuredClone(baseline);
  const extra = fixture.letters
    .filter((item) => item.status === "pending")
    .slice(0, 4);
  assert.equal(extra.length, 4);
  extra.forEach((item, index) => {
    item.status = "meeting";
    item.decision = "risk";
    item.round = index === 0 ? 2 : 1;
    item.receivedAt = new Date(
      Date.parse(item.receivedAt) + (index + 1) * 86400000,
    ).toISOString();
    item.history.push({
      at: item.receivedAt,
      actor: "시연 직원",
      action: "직원 분류: risk",
      note: "",
    });
  });
  extra[0].memo = "재논의 확인 메모";
  await b.evaluate(
    `(()=>{localStorage.setItem(${JSON.stringify(storageKey)},${JSON.stringify(JSON.stringify(fixture))});location.hash='#/staff/meetings';location.reload()})()`,
  );
  await b.sleep(600);
  await loginIfNeeded();
  await b.waitFor("!!document.querySelector('.meeting-agenda-table')");
  const rows = await b.evaluate(
    `(()=>[...document.querySelectorAll('.meeting-agenda-table tbody tr')].map(row=>({id:row.querySelector('strong')?.textContent,repeat:row.classList.contains('meeting-agenda-repeat'),icon:row.querySelector('img')?.naturalWidth})))()`,
  );
  assert.equal(rows.length, 5);
  assert.equal(rows[0].id, extra[0].id);
  assert.equal(rows[0].repeat, true);
  assert.ok(rows.every((row) => row.icon > 0));
  await b.evaluate(
    "(()=>{const tools=document.querySelector('.demo-tools');if(tools)tools.style.display='none'})()",
  );
  const desktopGeometry = await b.evaluate(
    `(()=>({sidebar:document.querySelector('.sidebar').getBoundingClientRect().width,table:document.querySelector('.meeting-agenda-panel').getBoundingClientRect().width,viewport:innerWidth}))()`,
  );
  console.log("W-06 desktop geometry", desktopGeometry);
  await b.screenshot(desktop);
  assert.equal(desktopGeometry.sidebar, 240);
  assert.ok(desktopGeometry.table > 1100 && desktopGeometry.table < 1140);

  await b.click("검색·필터");
  await b.input(".meeting-filter-panel input", extra[0].id);
  assert.equal(
    await b.evaluate(
      "document.querySelectorAll('.meeting-agenda-table tbody tr').length",
    ),
    1,
  );
  await b.input(".meeting-filter-panel input", "존재하지 않는 편지");
  assert.match(
    await b.evaluate("document.body.innerText"),
    /검색·필터에 맞는 회의 안건이 없습니다/,
  );
  await b.input(".meeting-filter-panel input", "");
  await b.input(".meeting-filter-panel select", "repeat");
  assert.equal(
    await b.evaluate(
      "document.querySelectorAll('.meeting-agenda-table tbody tr').length",
    ),
    1,
  );
  await b.input(".meeting-filter-panel select", "all");
  await b.evaluate(
    "document.querySelector('.meeting-filter-details').open=false",
  );

  await b.evaluate(
    "document.querySelector('.meeting-agenda-table tbody tr').click()",
  );
  await b.waitFor(
    "!!document.querySelector('dialog.meeting-preview-dialog[open]')",
  );
  assert.match(
    await b.evaluate(
      "document.querySelector('dialog.meeting-preview-dialog').innerText",
    ),
    /임시 저장·전체 확정/,
  );
  await b.evaluate(
    "document.querySelector('dialog.meeting-preview-dialog button[aria-label=닫기]').click()",
  );
  await b.click("결정 완료 0");
  assert.match(
    await b.evaluate("document.body.innerText"),
    /확정된 회의가 없습니다/,
  );
  await b.click("다음 회의 안건 5");

  await b.call("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 900,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await b.screenshot(mobile);
  const mobileGeometry = await b.evaluate(
    `(()=>({viewport:innerWidth,scroll:document.documentElement.scrollWidth,row:document.querySelector('.meeting-agenda-table tbody tr').getBoundingClientRect().width}))()`,
  );
  assert.ok(mobileGeometry.scroll <= mobileGeometry.viewport + 1);
  assert.ok(mobileGeometry.row <= mobileGeometry.viewport + 1);
  await b.call("Emulation.clearDeviceMetricsOverride");

  await b.evaluate("location.hash='#/staff/letters/all'");
  await b.waitFor("!!document.querySelector('.intake-letter-table')");
  await b.evaluate("location.hash='#/staff/replies/review'");
  await b.waitFor("document.body.innerText.includes('답장 검수')");
  await b.waitFor("!!document.querySelector('.reply-review-list')");
  await b.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  const passCard = await b.evaluate(
    "(()=>{const e=document.querySelector('.review-list-metrics section:last-child');return {count:Number(e.querySelector('strong')?.textContent.replace(/[^0-9]/g,'')),color:getComputedStyle(e).backgroundColor}})()",
  );
  if (passCard.count > 0) assert.equal(passCard.color, "rgb(229, 245, 232)");
  await b.screenshot(replyListDesktop);
  await b.evaluate("location.hash='#/staff/meetings'");
  await b.waitFor("!!document.querySelector('.meeting-agenda-table')");

  await b.click("회의 시작 · 안건 5통");
  await b.waitFor("document.body.innerText.includes('회의 진행 중')");
  let saved = JSON.parse(
    await b.evaluate(`localStorage.getItem(${JSON.stringify(storageKey)})`),
  );
  assert.equal(
    saved.meetings.find((item) => !item.finishedAt).letterIds.length,
    5,
  );
  await b.input(".meeting-grid .card:last-child input", "시연 담당자");
  await b.input(
    ".meeting-grid .card:last-child textarea",
    "기존 방식대로 회의 메모 저장",
  );
  await b.click("이 편지 결정 저장 · 다음 →");
  saved = JSON.parse(
    await b.evaluate(`localStorage.getItem(${JSON.stringify(storageKey)})`),
  );
  assert.equal(
    Object.keys(saved.meetings.find((item) => !item.finishedAt).decisions)
      .length,
    1,
  );
  await b.click("회의 종료하기");
  assert.match(
    await b.evaluate("document.querySelector('dialog[open]').innerText"),
    /미논의 4통/,
  );
  await b.click("회의 결과 최종 확정");
  await b.waitFor(
    "document.querySelector('.meeting-list-page .tabs')?.innerText.includes('결정 완료 1')",
  );
  saved = JSON.parse(
    await b.evaluate(`localStorage.getItem(${JSON.stringify(storageKey)})`),
  );
  assert.ok(
    saved.meetings.some(
      (item) => item.finishedAt && Object.keys(item.decisions).length === 1,
    ),
  );
  assert.equal(
    saved.letters.filter((item) => item.status === "meeting").length,
    4,
  );

  const emptyFixture = structuredClone(baseline);
  for (const item of emptyFixture.letters) {
    if (item.status === "meeting") item.status = "resolved";
  }
  await b.evaluate(
    `(()=>{localStorage.setItem(${JSON.stringify(storageKey)},${JSON.stringify(JSON.stringify(emptyFixture))});location.hash='#/staff/meetings';location.reload()})()`,
  );
  await b.sleep(500);
  await loginIfNeeded();
  await b.waitFor("!!document.querySelector('.meeting-agenda-panel .empty')");
  assert.match(
    await b.evaluate("document.body.innerText"),
    /다음 회의 안건이 없습니다/,
  );
  assert.equal(
    await b.evaluate(
      "[...document.querySelectorAll('button')].find(item=>item.textContent.includes('회의 시작 · 안건 0통'))?.disabled",
    ),
    true,
  );

  await b.evaluate(
    `(()=>{localStorage.setItem(${JSON.stringify(storageKey)},${JSON.stringify(JSON.stringify(fixture))});location.reload()})()`,
  );
  await b.sleep(500);
  await loginIfNeeded();
  await b.waitFor("!!document.querySelector('.meeting-agenda-table')");
  const staleFixture = structuredClone(fixture);
  for (const item of staleFixture.letters) {
    if (item.status === "meeting") item.status = "resolved";
  }
  await b.evaluate(
    `localStorage.setItem(${JSON.stringify(storageKey)},${JSON.stringify(JSON.stringify(staleFixture))})`,
  );
  await b.click("회의 시작 · 안건 5통");
  assert.equal(
    JSON.parse(
      await b.evaluate(`localStorage.getItem(${JSON.stringify(storageKey)})`),
    ).meetings.some((item) => !item.finishedAt),
    false,
  );
  assert.ok(
    await b.evaluate(
      "!!document.querySelector('.notice.error, .storage-recovery')",
    ),
  );

  assert.deepEqual(b.errors, []);
  assert.deepEqual(
    b.requests.filter(
      (url) =>
        !url.startsWith("http://127.0.0.1:5173/") &&
        !url.startsWith("data:") &&
        !url.startsWith("https://fonts.googleapis.com/") &&
        !url.startsWith("https://fonts.gstatic.com/"),
    ),
    [],
  );
  console.log("W-06 Mock browser PASS", { desktop, mobile });
} finally {
  b.close();
}
