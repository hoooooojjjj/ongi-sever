// Isolated Mock browser check for the W-04-1 result dialog. Start Vite and a
// dedicated Chrome profile with remote debugging before running this script.
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectBrowser } from "./browser-helpers.mjs";

const b = await connectBrowser();
const key = "ongi.prototype.v1";
const screenshots = {
  desktop: join(tmpdir(), "ongi-w041-desktop.png"),
  mobile: join(tmpdir(), "ongi-w041-mobile.png"),
};

async function loginIfNeeded() {
  if (await b.evaluate("!!document.querySelector('.staff-login')"))
    await b.click("시연용 로그인");
  else if (
    await b.evaluate("document.body.innerText.includes('시연용 로그인')")
  )
    await b.click("시연용 로그인");
}

async function loadFixture(state, id) {
  const route = `#/staff/letters/all/folders/F-DEMO/letters/${id}`;
  await b.evaluate(
    `(()=>{localStorage.setItem(${JSON.stringify(key)},${JSON.stringify(JSON.stringify(state))});location.hash=${JSON.stringify(route)};location.reload()})()`,
  );
  await b.waitFor("document.readyState === 'complete'");
  await loginIfNeeded();
  await b.waitFor(
    `location.hash.includes(${JSON.stringify(id)}) && document.querySelector('.review-detail .review-letter-code')?.textContent.startsWith('W-')`,
  );
}

async function chooseDecision(choice) {
  await b.evaluate(
    `(()=>{const item=document.querySelectorAll('input[name="decision"]')[${{ risk: 0, normal: 1, discard: 2 }[choice]}];if(!item)throw Error('decision missing');item.click()})()`,
  );
}

async function confirmAndRead() {
  await b.click("분류 확정");
  await b.waitFor(
    "!!document.querySelector('dialog.letter-result-dialog[open]')",
  );
  return b.evaluate(
    `(()=>{const d=document.querySelector('dialog.letter-result-dialog');return {text:d.innerText,summary:[...d.querySelectorAll('dd')].map(x=>x.textContent.trim()),nextDisabled:[...d.querySelectorAll('button')].find(x=>x.textContent.includes('다음 편지'))?.disabled}})()`,
  );
}

try {
  await b.call("Page.navigate", {
    url: "http://127.0.0.1:5173/dashboard/#/staff/letters/all",
  });
  await b.waitFor("document.readyState === 'complete'");
  await loginIfNeeded();
  const baseline = JSON.parse(
    await b.evaluate(
      `(()=>{const k='ongi.w041.baseline';const raw=sessionStorage.getItem(k)??sessionStorage.getItem('ongi.w06.baseline')??localStorage.getItem(${JSON.stringify(key)});sessionStorage.setItem(k,raw);return raw})()`,
    ),
  );
  const pending = baseline.letters.filter(
    (letter) => letter.status === "pending",
  );
  const target = pending.find((letter) => letter.analysis.kind === "risk");
  assert.ok(target, "a pending high risk fixture is required");
  const preCount = pending.length;

  for (const choice of ["risk", "normal", "discard"]) {
    await loadFixture(structuredClone(baseline), target.id);
    await chooseDecision(choice);
    const result = await confirmAndRead();
    assert.match(result.text, /분류가 확정됐어요/);
    if (choice === "discard") assert.match(result.text, /30일 이내 복원/);
    assert.equal(result.summary[0], target.id);
    assert.equal(result.summary[2], `${preCount - 1}통`);
    assert.equal(
      result.summary[1],
      {
        risk: "고위험군 회의 필요",
        normal: "일반 편지",
        discard: "답장 불필요",
      }[choice],
    );
    const saved = JSON.parse(
      await b.evaluate(`localStorage.getItem(${JSON.stringify(key)})`),
    );
    const changed = saved.letters.find((letter) => letter.id === target.id);
    assert.equal(changed.decision, choice);
    assert.equal(
      changed.status,
      { risk: "meeting", normal: "available", discard: "discarded" }[choice],
    );
    assert.equal(changed.history.length, target.history.length + 1);

    if (choice === "risk") {
      await b.call("Emulation.setDeviceMetricsOverride", {
        width: 1440,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await b.screenshot(screenshots.desktop);
      await b.call("Emulation.setDeviceMetricsOverride", {
        width: 390,
        height: 900,
        deviceScaleFactor: 1,
        mobile: true,
      });
      await b.screenshot(screenshots.mobile);
      const geometry = await b.evaluate(
        `(()=>{const r=document.querySelector('dialog.letter-result-dialog').getBoundingClientRect();return {left:r.left,right:r.right,viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth}})()`,
      );
      assert.ok(geometry.left >= 0 && geometry.right <= geometry.viewport + 1);
      assert.ok(geometry.scrollWidth <= geometry.viewport + 1);
      await b.call("Emulation.clearDeviceMetricsOverride");
      await b.click("다음 편지 검토하기 →");
      await b.waitFor(
        `location.hash.includes('/letters/') && !location.hash.endsWith(${JSON.stringify(target.id)})`,
      );
    } else if (choice === "normal") {
      await b.click("목록으로 돌아가기");
      await b.waitFor(`location.hash.endsWith('/letters/all')`);
      await b.evaluate("location.hash='#/staff/letters/records'");
      await b.waitFor("!!document.querySelector('.completed-letter-table')");
      assert.equal(
        await b.evaluate(
          "document.querySelector('.completed-letter-table tbody tr .completed-letter-date')?.title",
        ),
        changed.history.at(-1).at,
      );
      assert.equal(
        await b.evaluate(
          "document.querySelector('.completed-letter-table tbody tr .completed-letter-result')?.textContent.trim()",
        ),
        "일반 편지",
      );
    }
  }

  const last = structuredClone(baseline);
  for (const item of last.letters) {
    if (item.status === "pending" && item.id !== target.id) {
      item.status = "available";
      item.decision = "normal";
    }
  }
  await loadFixture(last, target.id);
  await chooseDecision("risk");
  const lastResult = await confirmAndRead();
  assert.equal(lastResult.summary[2], "0통");
  assert.equal(lastResult.nextDisabled, true);
  assert.match(lastResult.text, /남은 분류 대상 편지가 없습니다/);

  await loadFixture(structuredClone(baseline), target.id);
  await chooseDecision("risk");
  await b.evaluate(
    `(()=>{const button=[...document.querySelectorAll('.review-actions button')].find(item=>item.textContent.includes('분류 확정'));button.click();button.click()})()`,
  );
  await b.waitFor(
    "!!document.querySelector('dialog.letter-result-dialog[open]')",
  );
  const once = JSON.parse(
    await b.evaluate(`localStorage.getItem(${JSON.stringify(key)})`),
  );
  assert.equal(
    once.letters.find((letter) => letter.id === target.id).history.length,
    target.history.length + 1,
  );

  await loadFixture(structuredClone(baseline), target.id);
  await b.click("보류");
  await b.input("dialog textarea", "추가 확인 필요");
  await b.click("확정");
  assert.equal(
    await b.evaluate("!!document.querySelector('dialog.letter-result-dialog')"),
    false,
  );
  const held = JSON.parse(
    await b.evaluate(`localStorage.getItem(${JSON.stringify(key)})`),
  );
  assert.equal(
    held.letters.find((letter) => letter.id === target.id).status,
    "held",
  );
  await b.evaluate("location.hash='#/staff/letters/all'");
  await b.waitFor("!!document.querySelector('.intake-letter-overview')");
  assert.match(
    await b.evaluate(
      "document.querySelector('.intake-letter-table').innerText",
    ),
    /보류/,
  );
  await b.evaluate(
    "[...document.querySelectorAll('.intake-letter-links button')].find(button=>button.textContent.includes('분류 완료된 편지')).click()",
  );
  await b.waitFor("!!document.querySelector('.completed-letter-page')");
  assert.match(
    await b.evaluate(
      "document.querySelector('.completed-letter-table').innerText",
    ),
    /보류.*분류 대기 · 사유: 추가 확인 필요/s,
  );

  await loadFixture(structuredClone(baseline), target.id);
  await b.click("목록으로");
  await b.waitFor("location.hash.endsWith('/letters/all')");
  assert.match(await b.evaluate("document.body.innerText"), /우선 검토/);
  await b.evaluate("location.hash='#/staff/letters/all'");
  await b.waitFor("!!document.querySelector('.intake-page-header')");
  assert.match(
    await b.evaluate("document.body.innerText"),
    /아직 분류되지 않은 편지/,
  );

  await b.evaluate("location.hash='#/staff/replies/review'");
  await b.waitFor("document.body.innerText.includes('답장 검수')");
  const reply = baseline.replies.find((item) => item.status === "review");
  assert.ok(reply);
  await b.evaluate(
    `location.hash=${JSON.stringify(`#/staff/replies/review/items/${reply.id}`)}`,
  );
  await b.waitFor("!!document.querySelector('.reply-detail')");
  assert.match(
    await b.evaluate("document.body.innerText"),
    /원 고민 편지 보기/,
  );
  const rewrite = baseline.replies.find(
    (item) => item.status === "review" && item.recommendation === "rewrite",
  );
  assert.ok(rewrite);
  await b.evaluate(
    `location.hash=${JSON.stringify(`#/staff/replies/review/items/${rewrite.id}`)}`,
  );
  await b.waitFor(
    `document.querySelector('.reply-detail')?.textContent.includes(${JSON.stringify(rewrite.id)})`,
  );
  await b.evaluate(
    "document.querySelector('input[name=reply-decision][value=revision]').click()",
  );
  await b.click("수정 요청 확정");
  assert.match(
    await b.evaluate(
      "document.querySelector('dialog.reply-action-dialog').innerText",
    ),
    /수정 요청/,
  );
  await b.click("취소");
  await b.evaluate(
    "document.querySelector('input[name=reply-decision][value=reject]').click()",
  );
  await b.click("반려 확정");
  assert.match(
    await b.evaluate(
      "document.querySelector('dialog.reply-action-dialog').innerText",
    ),
    /다른 우체부/,
  );
  await b.click("취소");
  await b.evaluate(
    "document.querySelector('input[name=reply-decision][value=pass]').click()",
  );
  await b.click("통과 확정 · 다음 답장 →");
  await b.click("통과 확정");
  await b.waitFor(
    "!!document.querySelector('dialog.reply-result-dialog[open]')",
  );

  await loadFixture(structuredClone(baseline), target.id);
  await chooseDecision("risk");
  const changedStorage = structuredClone(baseline);
  changedStorage.letters.find((letter) => letter.id === target.id).status =
    "available";
  await b.evaluate(
    `localStorage.setItem(${JSON.stringify(key)},${JSON.stringify(JSON.stringify(changedStorage))})`,
  );
  await b.click("분류 확정");
  await b.sleep(500);
  assert.equal(
    await b.evaluate("!!document.querySelector('dialog.letter-result-dialog')"),
    false,
  );
  assert.equal(
    JSON.parse(
      await b.evaluate(`localStorage.getItem(${JSON.stringify(key)})`),
    ).letters.find((letter) => letter.id === target.id).decision,
    undefined,
  );
  assert.deepEqual(b.errors, []);
  const external = b.requests.filter(
    (url) =>
      !url.startsWith("http://127.0.0.1:5173/") &&
      !url.startsWith("data:") &&
      !url.startsWith("https://fonts.googleapis.com/") &&
      !url.startsWith("https://fonts.gstatic.com/"),
  );
  assert.deepEqual(external, []);
  console.log("W-04-1 Mock browser PASS", screenshots);
} finally {
  b.close();
}
