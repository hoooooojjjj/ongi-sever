// Disposable Chrome profile on port 9227 only. All fixtures are synthetic.
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectBrowser } from "./browser-helpers.mjs";
const b = await connectBrowser();
let other;
const state = () =>
  b.evaluate("JSON.parse(localStorage.getItem('ongi.prototype.v1'))");
const act = async (code) => {
  await b.call("Page.bringToFront");
  await b.evaluate(code);
  await b.sleep(150);
};
const route = (path) => act(`location.hash=${JSON.stringify("#/" + path)}`);
const role = (value) => b.input('select[aria-label="시연 역할 전환"]', value);
const mode = (label) =>
  act(
    `[...document.querySelectorAll('.review-modes button')].find(b=>b.textContent.startsWith(${JSON.stringify(label)})).click()`,
  );
function card(id, body) {
  return `(()=>{const c=[...document.querySelectorAll('.quick-review-card')].find(c=>c.textContent.includes(${JSON.stringify(id)}));if(!c)throw new Error('Missing quick card '+${JSON.stringify(id)});${body}})()`;
}
const cardButton = (id, text) =>
  act(
    card(
      id,
      `[...c.querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(text)}).click();`,
    ),
  );
const visible = (id) =>
  b.evaluate(
    `document.querySelector('main').innerText.includes(${JSON.stringify(id)})`,
  );
async function acknowledge(id) {
  assert.equal(
    await b.evaluate(
      card(
        id,
        "return [...c.querySelectorAll('button')].find(b=>['일반 확정','통과 확정'].includes(b.textContent)).disabled;",
      ),
    ),
    true,
  );
  await cardButton(id, "사본·근거 확인");
  assert.ok(
    await b.evaluate(
      "document.querySelectorAll('dialog[open] .document-canvas img').length>0",
    ),
  );
  await act(
    "document.querySelector('input[aria-label=\"사본과 판단 근거 직접 확인\"]').click()",
  );
  await b.click("확인 완료");
}
async function select(id) {
  await act(
    card(
      id,
      "const input=c.querySelector('input[type=checkbox]');if(!input.checked)input.click();",
    ),
  );
}
async function rowButton(id, text) {
  await act(
    `(()=>{const row=[...document.querySelectorAll('tbody tr')].find(r=>r.textContent.includes(${JSON.stringify(id)}));[...row.querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(text)}).click();})()`,
  );
}
try {
  await b.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await b.call("Page.navigate", { url: "http://127.0.0.1:5173/dashboard/" });
  await b.waitFor("document.querySelector('main')!==null");
  await act(
    "Object.keys(localStorage).filter(k=>k.startsWith('ongi.prototype.')).forEach(k=>localStorage.removeItem(k));location.href='/dashboard/'",
  );
  await b.click("시연용 로그인");
  // Add controlled fixtures without modifying any user's browser/profile or calling APIs.
  await act(`(()=>{
 const s=JSON.parse(localStorage.getItem('ongi.prototype.v1'));
 const base=s.letters.find(l=>l.analysis.kind==='normal');
 const make=(id)=>({...structuredClone(base),id,status:'pending',decision:undefined,postmanId:undefined,selectedAt:undefined,assignedAt:undefined,reviewPreference:undefined,excludedPostmen:[],processing:{...structuredClone(base.processing),id:crypto.randomUUID()},history:[{at:s.now,actor:'시연 시스템',action:'합성 검토 자료',note:''}]});
 for(const id of ['A-QUICK-1','A-QUICK-2','A-QUICK-FORCE'])s.letters.push(make(id));
 const risk=make('A-QUICK-RISK');risk.analysis.kind='risk';risk.analysis.riskSignals=['가상 위험 신호'];s.letters.push(risk);
 const failed=make('A-QUICK-FAILED');failed.processing.ocrStatus='failed';failed.processing.aiStatus='skipped';failed.processing.error='합성 OCR 실패';s.letters.push(failed);
 const active=make('A-QUICK-PENDING');active.processing={...active.processing,ocrStatus:'pending',aiStatus:'pending',ocrStartedAt:Date.now()+600000,ocrFinishedAt:Date.now()+610000,aiStartedAt:Date.now()+620000,aiFinishedAt:Date.now()+630000};s.letters.push(active);
 const rbase=s.replies.find(r=>r.recommendation==='pass');
 for(const suffix of ['1','2','FORCE','ISSUE']){const l=make('A-REPLY-'+suffix);l.status='review';l.decision='normal';l.postmanId='시연 우체부 가';s.letters.push(l);const r={...structuredClone(rbase),id:'R-QUICK-'+suffix,letterId:l.id,postmanId:l.postmanId,version:1,processing:{...structuredClone(rbase.processing),id:crypto.randomUUID(),inputVersion:1},previousVersions:[],history:[],reviewPreference:undefined};if(suffix==='ISSUE')r.issues=['가상 미충족 항목'];s.replies.push(r);}
 localStorage.setItem('ongi.prototype.v1',JSON.stringify(s));location.hash='#/staff/letters/review';location.reload();})()`);
  await b.waitFor("document.querySelector('.quick-review-list')!==null");
  assert.ok(await visible("A-QUICK-1"));
  assert.ok(
    !(await visible("A-QUICK-RISK")) && !(await visible("A-QUICK-PENDING")),
  );
  await cardButton("A-QUICK-FORCE", "정밀 검토로 이동");
  await b.waitFor(
    "!!JSON.parse(localStorage.getItem('ongi.prototype.v1')).letters.find(l=>l.id==='A-QUICK-FORCE').reviewPreference",
  );
  assert.ok(
    (await state()).letters.find((l) => l.id === "A-QUICK-FORCE")
      .reviewPreference,
  );
  let detailText = await b.evaluate(
    "document.querySelector('tbody').innerText",
  );
  assert.ok(
    detailText.includes("A-QUICK-FORCE") &&
      detailText.includes("A-QUICK-RISK") &&
      detailText.includes("A-QUICK-FAILED") &&
      detailText.includes("판독 불가"),
  );
  assert.ok(!detailText.includes("A-QUICK-PENDING"));
  await b.call("Page.reload");
  await b.waitFor("document.querySelector('.quick-review-list')!==null");
  assert.ok(!(await visible("A-QUICK-FORCE")));
  await acknowledge("A-QUICK-1");
  await cardButton("A-QUICK-1", "일반 확정");
  // A second same-origin tab changes the viewed result while confirmation is open.
  const target = await b.call("Target.createTarget", {
    url: "http://127.0.0.1:5173/dashboard/",
  });
  other = await connectBrowser(9227, target.targetId);
  await other.waitFor("document.querySelector('main')!==null");
  await other.evaluate(
    "(()=>{const s=JSON.parse(localStorage.getItem('ongi.prototype.v1'));s.letters.find(l=>l.id==='A-QUICK-1').analysis.evidence.push('새 합성 근거');localStorage.setItem('ongi.prototype.v1',JSON.stringify(s));})()",
  );
  await b.waitFor(
    "[...document.querySelectorAll('dialog[open] button')].find(b=>b.textContent==='직원 최종 확정')?.disabled===true",
  );
  assert.equal(
    (await state()).letters.find((l) => l.id === "A-QUICK-1").status,
    "pending",
  );
  await b.click("×");
  await acknowledge("A-QUICK-1");
  await acknowledge("A-QUICK-2");
  await select("A-QUICK-1");
  await select("A-QUICK-2");
  await b.screenshot(join(tmpdir(), "ongi-letter-quick-review.png"));
  await b.click("선택한 편지 일괄 일반 확정");
  assert.ok(
    (
      await b.evaluate("document.querySelector('dialog[open]').innerText")
    ).includes("2통"),
  );
  await b.click("직원 최종 확정");
  for (const id of ["A-QUICK-1", "A-QUICK-2"])
    assert.equal(
      (await state()).letters.find((l) => l.id === id).status,
      "available",
    );
  assert.equal(
    (await state()).letters.find((l) => l.id === "A-QUICK-RISK").status,
    "pending",
  );
  await role("postman");
  await b.click("시연용 로그인");
  const choices = await b.evaluate(
    "document.querySelector('.mobile-frame').innerText",
  );
  assert.ok(
    choices.includes("A-QUICK-1") &&
      choices.includes("A-QUICK-2") &&
      !choices.includes("A-QUICK-RISK"),
  );
  await role("staff");
  await route("staff/replies/review");
  assert.ok(await visible("R-QUICK-1"));
  assert.ok(!(await visible("R-QUICK-ISSUE")));
  await cardButton("R-QUICK-FORCE", "정밀 검토로 이동");
  await b.waitFor(
    "!!JSON.parse(localStorage.getItem('ongi.prototype.v1')).replies.find(r=>r.id==='R-QUICK-FORCE').reviewPreference",
  );
  detailText = await b.evaluate("document.querySelector('tbody').innerText");
  assert.ok(
    detailText.includes("R-QUICK-FORCE") &&
      detailText.includes("R-QUICK-ISSUE") &&
      detailText.includes("판독 불가"),
  );
  await b.screenshot(join(tmpdir(), "ongi-reply-detailed-review.png"));
  await mode("빠른 확인");
  await acknowledge("R-QUICK-1");
  await acknowledge("R-QUICK-2");
  await select("R-QUICK-1");
  await select("R-QUICK-2");
  await b.click("선택한 답장 일괄 통과");
  await b.click("직원 최종 확정");
  for (const id of ["R-QUICK-1", "R-QUICK-2"]) {
    const r = (await state()).replies.find((r) => r.id === id);
    assert.equal(r.status, "shipping");
    assert.equal(r.approvedVersion, 1);
  }
  await mode("정밀 검토");
  await rowButton("R-QUICK-FORCE", "검수 상세");
  await act(
    "document.querySelectorAll('input[name=reply-decision]')[1].click()",
  );
  await b.click("처리 확정");
  await act(
    "document.querySelectorAll('dialog[open] input[type=checkbox]')[2].click()",
  );
  await b.click("수정 요청 보내기");
  const revised = (await state()).replies.find((r) => r.id === "R-QUICK-FORCE");
  assert.equal(revised.message, "");
  assert.equal(revised.status, "revision");
  await role("postman");
  await act(
    "document.querySelector('.mobile-frame .tabs button:last-child').click()",
  );
  assert.ok(
    (
      await b.evaluate("document.querySelector('.mobile-frame').innerText")
    ).includes("상담 안내 QR 미동봉"),
  );
  await act(
    `(()=>{const c=[...document.querySelectorAll('.mobile-frame .card')].find(c=>c.textContent.includes(${JSON.stringify(revised.letterId)}));[...c.querySelectorAll('button')].find(b=>b.textContent==='다시 등록해서 보내기').click();})()`,
  );
  await b.click("시연용 샘플 이미지 추가");
  await act(
    "document.querySelector('dialog[open] .field input[type=checkbox]').click()",
  );
  await b.click("답장 보내기");
  await b.click("답장 제출 확인");
  await b.click("처음 화면으로");
  await b.waitFor(
    "JSON.parse(localStorage.getItem('ongi.prototype.v1')).replies.find(r=>r.id==='R-QUICK-FORCE').processing.aiStatus==='completed'",
  );
  const resubmitted = (await state()).replies.find(
    (r) => r.id === "R-QUICK-FORCE",
  );
  assert.equal(resubmitted.version, 2);
  assert.ok(
    resubmitted.reviewPreference &&
      resubmitted.previousVersions[0].reviewPreference,
  );
  await role("staff");
  await route("staff/replies/review");
  assert.ok(!(await visible("R-QUICK-FORCE")));
  await mode("정밀 검토");
  await rowButton("R-QUICK-FORCE", "검수 상세");
  await act(
    "document.querySelectorAll('input[name=reply-decision]')[0].click()",
  );
  await b.click("처리 확정");
  await b.click("통과 최종 확정");
  assert.equal(
    (await state()).replies.find((r) => r.id === "R-QUICK-FORCE")
      .approvedVersion,
    2,
  );
  const rejection = (await state()).replies.find(
    (r) => r.status === "review" && r.recommendation === "rewrite",
  );
  await route("staff/replies/review/items/" + rejection.id);
  await act(
    "document.querySelectorAll('input[name=reply-decision]')[2].click()",
  );
  await b.click("처리 확정");
  await b.click("반려하기");
  const released = (await state()).letters.find(
    (l) => l.id === rejection.letterId,
  );
  assert.equal(released.status, "available");
  assert.equal(released.postmanId, undefined);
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
    "Quick review PASS: separated queues, original/evidence attestation, no unreviewed selection, stale cross-tab confirmation blocked, eligible-only letter/reply batches, detailed preference after reload and reply revisions, postman eligibility, optional-message revision/resubmit/pass/reject; no external API/DB calls.",
  );
} finally {
  if (other) {
    await other.call("Page.close").catch(() => {});
    other.close();
  }
  b.close();
}
