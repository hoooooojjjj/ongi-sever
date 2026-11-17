// Synthetic legacy records only, in the isolated Chrome profile on port 9227.
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectBrowser } from "./browser-helpers.mjs";
const b = await connectBrowser();
const id = "A-35953DC0";
const state = () =>
  b.evaluate("JSON.parse(localStorage.getItem('ongi.prototype.v1'))");
const cardAction = async (text) => {
  await b.evaluate(
    `(()=>{const c=[...document.querySelectorAll('.mobile-frame .card')].find(c=>c.textContent.includes(${JSON.stringify(id)}));const button=[...c.querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(text)});if(!button||button.disabled)throw new Error('Missing/enabled card action');button.click();})()`,
  );
  await b.sleep(200);
};
try {
  await b.call("Page.navigate", {
    url: "http://127.0.0.1:5173/dashboard/postman/",
  });
  await b.waitFor("document.querySelector('main')!==null");
  await b.evaluate(`(()=>{
    const s=JSON.parse(localStorage.getItem('ongi.prototype.v1'));
    const postman='시연 우체부 가';
    const make=(id)=>({...structuredClone(s.letters[0]),id,status:'assignment_pending',decision:'normal',postmanId:postman,selectedAt:undefined,assignedAt:undefined,excludedPostmen:[],history:[{at:s.now,action:'배정 신청',actor:postman,note:'합성 구버전 기록'}]});
    const normal=make('${id}');
    const risk=make('A-LEGACY-RISK');risk.decision='risk';
    const unclear=make('A-LEGACY-UNCLEAR');delete unclear.postmanId;
    const fixtureIds=[normal.id,risk.id,unclear.id];
    s.letters=s.letters.filter(l=>!fixtureIds.includes(l.id));s.letters.push(normal,risk,unclear);
    s.replies=s.replies.filter(r=>!fixtureIds.includes(r.letterId));
    localStorage.setItem('ongi.prototype.v1',JSON.stringify(s));
    const drafts=JSON.parse(localStorage.getItem('ongi.prototype.reply-drafts')||'{}');
    drafts[postman+'/${id}']=[normal.pages[0]];
    localStorage.setItem('ongi.prototype.reply-drafts',JSON.stringify(drafts));
  })()`);
  const before = await state();
  const savedDrafts = await b.evaluate(
    "localStorage.getItem('ongi.prototype.reply-drafts')",
  );
  await b.call("Page.reload");
  await b.sleep(600);
  if (
    (await b.evaluate(
      "!!document.querySelector('select[aria-label=\"우체부 계정 전환\"]')",
    )) === false
  )
    await b.click("시연용 로그인");
  await b.input('select[aria-label="우체부 계정 전환"]', "시연 우체부 가");
  await b.evaluate(
    "document.querySelector('.mobile-frame .tabs button:last-child').click()",
  );
  await b.sleep(150);
  let s = await state();
  const fixed = s.letters.find((l) => l.id === id);
  assert.equal(fixed.status, "claimed");
  assert.equal(fixed.postmanId, "시연 우체부 가");
  assert.equal(fixed.selectedAt, before.now);
  assert.deepEqual(fixed.pages, before.letters.find((l) => l.id === id).pages);
  assert.equal(
    await b.evaluate("localStorage.getItem('ongi.prototype.reply-drafts')"),
    savedDrafts,
  );
  assert.equal(
    s.letters.find((l) => l.id === "A-LEGACY-RISK").status,
    "assignment_pending",
  );
  assert.equal(
    s.letters.find((l) => l.id === "A-LEGACY-UNCLEAR").status,
    "assignment_pending",
  );
  assert.ok(
    !(await b.evaluate("document.body.innerText")).includes(
      "직원 배정 확인 대기",
    ),
  );
  await cardAction("원 사연 보기");
  assert.ok(
    await b.evaluate(
      "document.querySelectorAll('dialog[open] .document-canvas').length>0",
    ),
  );
  await b.click("×");
  await b.click("답장 쓰기 전에 가이드라인 확인하기");
  assert.ok(
    (
      await b.evaluate("document.querySelector('dialog[open]').innerText")
    ).includes("가이드라인"),
  );
  await b.click("×");
  await cardAction("내 답장 등록해서 보내기");
  assert.ok(
    await b.evaluate("document.querySelectorAll('dialog[open] img').length>0"),
    "existing draft opens without a staff approval",
  );
  await b.click("×");
  await b.screenshot(join(tmpdir(), "ongi-self-selection.png"));
  const history = fixed.history;
  await b.call("Page.reload");
  await b.sleep(500);
  assert.deepEqual(
    (await state()).letters.find((l) => l.id === id).history,
    history,
  );
  await b.input('select[aria-label="시연 역할 전환"]', "staff");
  await b.evaluate("location.hash='#/staff/assignments'");
  await b.waitFor(
    "document.querySelector('h1')?.textContent==='우체부 선택 현황'",
  );
  const body = await b.evaluate("document.querySelector('main').innerText");
  assert.ok(
    body.includes(id) &&
      body.includes("A-LEGACY-RISK") &&
      body.includes("A-LEGACY-UNCLEAR"),
  );
  assert.ok(body.includes("조회 전용") && body.includes("자동 변경하지"));
  assert.ok(
    !(
      await b.evaluate(
        "[...document.querySelectorAll('main button')].map(b=>b.textContent).join(' ')",
      )
    ).includes("배정 확정"),
  );
  await b.screenshot(join(tmpdir(), "ongi-selection-status.png"));
  assert.deepEqual(b.errors, []);
  assert.deepEqual(
    b.requests.filter(
      (u) =>
        /^https?:/.test(u) &&
        (!u.startsWith("http://127.0.0.1:5173/") || /\/v1\//.test(u)),
    ),
    [],
  );
  console.log(
    "Selection PASS: synthetic reported-ID legacy repair, enabled original/guidelines/draft upload, preserved owner/pages/draft/history, idempotent reload, ambiguous/high-risk unchanged and reported, read-only staff view; no external/API calls.",
  );
} finally {
  b.close();
}
