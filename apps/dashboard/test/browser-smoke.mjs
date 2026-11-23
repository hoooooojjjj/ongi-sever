// Run against an isolated Chrome profile on port 9227 and the existing Vite server.
// This resets only that isolated profile's ongi.prototype.* keys.
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectBrowser } from "./browser-helpers.mjs";
const b = await connectBrowser();
const state = () =>
  b.evaluate(`JSON.parse(localStorage.getItem('ongi.prototype.v1'))`);
const act = async (code) => {
  await b.evaluate(code);
  await b.sleep(150);
};
const check = async (text) =>
  assert.ok((await b.evaluate("document.body.innerText")).includes(text), text);
const route = async (path) => {
  await act(`location.hash=${JSON.stringify("#/" + path)}`);
};
const role = async (id) => b.input('select[aria-label="시연 역할 전환"]', id);
async function rowButton(id, text) {
  await act(
    `(()=>{const row=[...document.querySelectorAll('tr')].find(r=>r.textContent.includes(${JSON.stringify(id)}));if(!row)throw new Error('Missing row '+${JSON.stringify(id)});const button=[...row.querySelectorAll('button')].find(x=>x.textContent.trim()===${JSON.stringify(text)});if(!button)throw new Error('Missing row button');button.click();})()`,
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
  await b.sleep(600);
  await act(
    `Object.keys(localStorage).filter(k=>k.startsWith('ongi.prototype.')).forEach(k=>localStorage.removeItem(k));location.hash='#/staff/folders';location.reload();`,
  );
  await b.sleep(800);
  await b.click("시연용 로그인");
  await check("고민 편지 접수·분류");
  await b.click("새 접수 편지 불러오기");
  assert.ok(
    (await state()).folders.every((f) => f.id !== "F-NEW-SAMPLE"),
    "staff query does not generate samples",
  );
  await b.openDemoTools();
  await b.click("합성 접수 5통 생성");
  assert.equal(
    (await state()).letters.filter((l) => l.folderId === "F-NEW-SAMPLE").length,
    5,
  );
  await b.screenshot(join(tmpdir(), "ongi-staff-folders.png"));
  await role("volunteer");
  await b.click("시연용 인증");
  await b.click("시연용 로그인");
  await b.click("가상 편지 5통 준비 (첫 편지는 2장)");
  await check("촬영한 고민 편지 5통");
  await b.screenshot(join(tmpdir(), "ongi-volunteer-batch.png"));
  await act(
    `document.querySelector('.mobile-frame input[type=checkbox]').click()`,
  );
  await b.click("5통 한 번에 보내기");
  await check("시연용 전송 실패");
  await b.click("다시 보내기");
  await check("5통 전송 완료");
  let s = await state();
  const folder = s.folders[0];
  const letters = s.letters.filter((l) => l.folderId === folder.id);
  assert.equal(letters.length, 5);
  assert.equal(letters[0].pages.length, 2);
  await role("staff");
  await route(`staff/folders/${folder.id}`);
  await rowButton(letters[0].id, "편지 열기");
  await b.waitFor(
    `JSON.parse(localStorage.getItem('ongi.prototype.v1')).letters.find(l=>l.id===${JSON.stringify(letters[0].id)}).processing.aiStatus==='completed'`,
  );
  await act(
    `document.querySelector('input[name=classification][value=normal]').click()`,
  );
  await b.click("분류 확정");
  await b.click("최종 확정");
  assert.equal(
    (await state()).letters.find((l) => l.id === letters[0].id).status,
    "available",
  );
  await route(`staff/folders/${folder.id}/letters/${letters[1].id}`);
  await b.waitFor(
    `JSON.parse(localStorage.getItem('ongi.prototype.v1')).letters.find(l=>l.id===${JSON.stringify(letters[1].id)}).processing.aiStatus==='completed'`,
  );
  await act(
    `document.querySelector('input[name=classification][value=risk]').click()`,
  );
  await b.click("분류 확정");
  await b.click("최종 확정");
  await route("staff/meetings");
  await b.click("회의 시작 · 안건 2통");
  await b.input(".meeting-grid .card:last-child input", "시연 직원");
  await b.input(".meeting-grid textarea", "일반 전환 시연");
  await b.input(".meeting-grid .card:last-child select", "일반 편지로 전환");
  await b.click("이 편지 결정 저장 · 다음 →");
  await b.input(".meeting-grid .card:last-child select", "재논의");
  await b.input(".meeting-grid .card:last-child input", "시연 직원");
  await b.input(".meeting-grid textarea", "다음 회의에서 확인");
  await act(
    `(()=>{const e=[...document.querySelectorAll('.meeting-grid select')].at(-1);e.value='정보 부족';e.dispatchEvent(new Event('change',{bubbles:true}));})()`,
  );
  await b.input(
    ".meeting-grid .card:last-child .field:last-of-type textarea",
    "상세 정보 확인",
  );
  await b.click("이 편지 결정 저장 · 다음 →");
  await b.click("회의 종료하기");
  await b.click("회의 결과 최종 확정");
  await check("결정 완료 기록");
  assert.equal(
    (await state()).letters.find((l) => l.id === letters[1].id).round,
    2,
  );
  await role("postman");
  await b.click("시연용 로그인");
  await act(
    `(()=>{const card=[...document.querySelectorAll('.mobile-frame .card')].find(c=>c.textContent.includes(${JSON.stringify(letters[0].id)}));card.querySelector('button').click();})()`,
  );
  assert.equal(
    await b.evaluate("document.querySelectorAll('dialog[open] img').length"),
    0,
  );
  await b.click("내 답장함에 담기");
  await b.click("내 답장함으로 가기");
  await check("내 답장 등록해서 보내기");
  assert.ok(
    !(await b.evaluate("document.body.innerText")).includes(
      "직원 배정 확인 대기",
    ),
  );
  assert.equal(
    (await state()).letters.find((l) => l.id === letters[0].id).status,
    "claimed",
  );
  await b.input('select[aria-label="우체부 계정 전환"]', "시연 우체부 나");
  assert.ok(
    !(
      await b.evaluate("document.querySelector('.mobile-frame').innerText")
    ).includes(letters[0].id),
  );
  await role("staff");
  await route("staff/assignments");
  await check("우체부 선택 현황");
  assert.ok(
    !(await b.evaluate("document.body.innerText")).includes("직원 배정 확정"),
  );
  await role("postman");
  await b.input('select[aria-label="우체부 계정 전환"]', "시연 우체부 가");
  await b.click("내 답장 2").catch(async () => {
    await act(
      `document.querySelector('.mobile-frame .tabs button:last-child').click()`,
    );
  });
  await act(
    `(()=>{const c=[...document.querySelectorAll('.mobile-frame .card')].find(c=>c.textContent.includes(${JSON.stringify(letters[0].id)}));[...c.querySelectorAll('button')].find(x=>x.textContent==='내 답장 등록해서 보내기').click();})()`,
  );
  await b.click("시연용 샘플 이미지 추가");
  await b.click("시연용 샘플 이미지 추가");
  await act(
    `document.querySelector('dialog[open] .field input[type=checkbox]').click()`,
  );
  await b.click("답장 보내기");
  await b.click("답장 제출 확인");
  await check("수고하셨어요, 우체부님!");
  await b.click("처음 화면으로");
  s = await state();
  const reply = s.replies.find((r) => r.letterId === letters[0].id);
  assert.equal(reply.pages.length, 2);
  await role("staff");
  await route(`staff/replies/${reply.id}`);
  await b.waitFor(
    `JSON.parse(localStorage.getItem('ongi.prototype.v1')).replies.find(r=>r.id===${JSON.stringify(reply.id)}).processing.aiStatus==='completed'`,
  );
  await b.screenshot(join(tmpdir(), "ongi-reply-detail.png"));
  await act(
    `document.querySelectorAll('input[name=reply-decision]')[1].click()`,
  );
  await b.click("처리 확정");
  await act(
    `document.querySelector('dialog[open] input[type=checkbox]').click()`,
  );
  await b.input("dialog[open] textarea", "마지막 장 확인 후 다시 보내 주세요.");
  await b.click("수정 요청 보내기");
  assert.equal(
    (await state()).letters.find((l) => l.id === letters[0].id).status,
    "revision",
  );
  await role("postman");
  await act(
    `document.querySelector('.mobile-frame .tabs button:last-child').click()`,
  );
  await check("마지막 장 확인 후 다시 보내 주세요.");
  await act(
    `(()=>{const c=[...document.querySelectorAll('.mobile-frame .card')].find(c=>c.textContent.includes(${JSON.stringify(letters[0].id)}));[...c.querySelectorAll('button')].find(x=>x.textContent==='다시 등록해서 보내기').click();})()`,
  );
  await b.click("시연용 샘플 이미지 추가");
  await act(
    `document.querySelector('dialog[open] .field input[type=checkbox]').click()`,
  );
  await b.click("답장 보내기");
  await b.click("답장 제출 확인");
  await b.click("처음 화면으로");
  await role("staff");
  await route(`staff/replies/${reply.id}`);
  await b.waitFor(
    `JSON.parse(localStorage.getItem('ongi.prototype.v1')).replies.find(r=>r.id===${JSON.stringify(reply.id)}).processing.aiStatus==='completed'`,
  );
  await act(`document.querySelector('input[name=reply-decision]').click()`);
  await b.click("처리 확정");
  await b.click("통과 최종 확정");
  s = await state();
  assert.equal(s.replies.find((r) => r.id === reply.id).version, 2);
  assert.equal(
    s.letters.find((l) => l.id === letters[0].id).status,
    "shipping",
  );
  const reject = s.replies.find(
    (r) => r.status === "review" && r.recommendation === "rewrite",
  );
  await route(`staff/replies/${reject.id}`);
  await act(
    `document.querySelectorAll('input[name=reply-decision]')[2].click()`,
  );
  await b.click("처리 확정");
  await b.click("반려하기");
  s = await state();
  assert.equal(
    s.letters.find((l) => l.id === reject.letterId).status,
    "available",
  );
  assert.equal(
    s.letters.find((l) => l.id === reject.letterId).postmanId,
    undefined,
  );
  await b.openDemoTools();
  await b.click("＋7일 · 검토 기한 시연");
  s = await state();
  assert.equal(s.letters.find((l) => l.id === letters[2].id).status, "pending");
  assert.equal(s.letters.find((l) => l.id === letters[4].id).status, "pending");
  const serialized = await b.evaluate(
    "localStorage.getItem('ongi.prototype.v1')",
  );
  await b.call("Page.reload");
  await b.sleep(700);
  assert.equal(
    await b.evaluate("localStorage.getItem('ongi.prototype.v1')"),
    serialized,
  );
  await role("postman");
  await b.call("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await b.screenshot(join(tmpdir(), "ongi-postman-mobile.png"));
  assert.equal(
    await b.evaluate("document.documentElement.scrollWidth > innerWidth"),
    false,
    "mobile overflow",
  );
  assert.deepEqual(b.errors, []);
  const external = b.requests.filter(
    (url) => /^https?:/.test(url) && !url.startsWith("http://127.0.0.1:5173/"),
  );
  assert.deepEqual(external, [], "no external API calls");
  console.log(
    "Browser PASS: volunteer failure/retry + 5 letters, staff classification, immediate exclusive postman selection and read-only staff status, original hidden before choice, meeting/defer, two-page submission, revision/resubmit/pass, rejection, deadline without auto-publication, refresh, mobile. No runtime exceptions or external API calls.",
  );
  console.log(
    "Screenshots:",
    ...[
      "ongi-staff-folders.png",
      "ongi-volunteer-batch.png",
      "ongi-reply-detail.png",
      "ongi-postman-mobile.png",
    ].map((x) => join(tmpdir(), x)),
  );
} finally {
  b.close();
}
