// Only run against an isolated Chrome profile on 9227. Synthetic Mock data only.
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectBrowser } from "./browser-helpers.mjs";
const b = await connectBrowser();
const state = () =>
  b.evaluate("JSON.parse(localStorage.getItem('ongi.prototype.v1'))");
const act = async (code) => {
  await b.evaluate(code);
  await b.sleep(150);
};
const route = (path) => act(`location.hash=${JSON.stringify("#/" + path)}`);
const role = (value) => b.input('select[aria-label="시연 역할 전환"]', value);
const toggleReason = (index) =>
  act(
    `document.querySelectorAll('dialog[open] input[type=checkbox]')[${index}].click()`,
  );
const disabled = () =>
  b.evaluate(
    "[...document.querySelectorAll('dialog[open] button')].find(b=>b.textContent==='수정 요청 보내기').disabled",
  );
const items = () =>
  b.evaluate(
    "[...document.querySelector('dialog[open]').querySelectorAll('label.check')].map(l=>l.textContent.trim())",
  );
let reply;
async function openRequest() {
  await route("staff/replies/" + reply.id);
  await b.waitFor(
    "document.querySelector('input[name=reply-decision]')!==null",
  );
  await act(
    "document.querySelectorAll('input[name=reply-decision]')[1].click()",
  );
  await b.click("처리 확정");
  await b.waitFor("document.querySelector('dialog[open] textarea')!==null");
}
async function mine() {
  await role("postman");
  if (
    !(await b.evaluate(
      "!!document.querySelector('select[aria-label=\"우체부 계정 전환\"]')",
    ))
  )
    await b.click("시연용 로그인");
  await b.input('select[aria-label="우체부 계정 전환"]', reply.postmanId);
  await act(
    "document.querySelector('.mobile-frame .tabs button:last-child').click()",
  );
}
async function cardAction(text) {
  await act(
    `(()=>{const c=[...document.querySelectorAll('.mobile-frame .card')].find(c=>c.textContent.includes(${JSON.stringify(reply.letterId)}));const button=[...c.querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(text)});if(!button||button.disabled)throw new Error('Card action unavailable');button.click();})()`,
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
  // Reset only the disposable test profile's demo keys, never the user's profile.
  await act(
    "Object.keys(localStorage).filter(k=>k.startsWith('ongi.prototype.')).forEach(k=>localStorage.removeItem(k));location.href='/dashboard/'",
  );
  await b.click("시연용 로그인");
  reply = (await state()).replies.find(
    (r) =>
      r.status === "review" &&
      r.recommendation === "pass" &&
      r.processing.aiStatus === "completed",
  );
  assert.ok(reply);
  await openRequest();
  const options = await items();
  assert.equal(options.length, 5);
  assert.equal(await disabled(), true, "no reason");
  await b.input("dialog[open] textarea", "메시지만 입력");
  assert.equal(await disabled(), true, "a message alone cannot submit");
  await b.input("dialog[open] textarea", "");
  await toggleReason(0);
  await toggleReason(2);
  assert.equal(await disabled(), false, "basic reasons without a message");
  assert.ok(
    (
      await b.evaluate("document.querySelector('dialog[open]').innerText")
    ).includes("추가 메시지 (선택)"),
  );
  await b.input("dialog[open] textarea", "기본 항목의 추가 안내");
  assert.equal(await disabled(), false, "basic reasons with a message");
  await b.input("dialog[open] textarea", "");
  await toggleReason(4);
  assert.equal(await disabled(), true, "other with no message");
  assert.ok(
    (
      await b.evaluate(
        "document.querySelector('#revision-message-help').innerText",
      )
    ).includes("반드시"),
  );
  await b.input("dialog[open] textarea", " \t\n ");
  assert.equal(await disabled(), true, "other with whitespace only");
  await b.input(
    "dialog[open] textarea",
    "위쪽 여백을 포함해 다시 촬영해 주세요.",
  );
  assert.equal(await disabled(), false, "other with concrete guidance");
  await toggleReason(4);
  await b.input("dialog[open] textarea", "");
  await b.screenshot(join(tmpdir(), "ongi-revision-optional.png"));
  await b.click("수정 요청 보내기");
  let saved = (await state()).replies.find((r) => r.id === reply.id);
  assert.equal(saved.status, "revision");
  assert.deepEqual(saved.feedbackIssues, [options[0], options[2]]);
  assert.equal(saved.message, "");
  await mine();
  const card = `(()=>{const c=[...document.querySelectorAll('.mobile-frame .card')].find(c=>c.textContent.includes(${JSON.stringify(reply.letterId)}));return {items:[...c.querySelectorAll('ul[aria-label="수정 요청 항목"] li')].map(i=>i.textContent),message:c.querySelector('blockquote')?.textContent??null};})()`;
  assert.deepEqual(await b.evaluate(card), {
    items: [options[0], options[2]],
    message: null,
  });
  await b.screenshot(join(tmpdir(), "ongi-revision-postman.png"));
  await cardAction("다시 등록해서 보내기");
  await b.click("시연용 샘플 이미지 추가");
  await act(
    "document.querySelector('dialog[open] .field input[type=checkbox]').click()",
  );
  await b.click("답장 보내기");
  await b.click("답장 제출 확인");
  await b.click("처음 화면으로");
  saved = (await state()).replies.find((r) => r.id === reply.id);
  assert.equal(saved.version, reply.version + 1);
  assert.equal(saved.status, "review");
  assert.deepEqual(saved.previousVersions[0].feedbackIssues, [
    options[0],
    options[2],
  ]);
  assert.equal(saved.previousVersions[0].message, "");
  await role("staff");
  await b.waitFor(
    `JSON.parse(localStorage.getItem('ongi.prototype.v1')).replies.find(r=>r.id===${JSON.stringify(reply.id)}).processing.aiStatus==='completed'`,
  );
  await openRequest();
  await toggleReason(4);
  await b.input(
    "dialog[open] textarea",
    "  두 번째 장의 위쪽 여백을 확인해 주세요.  ",
  );
  await b.click("수정 요청 보내기");
  saved = (await state()).replies.find((r) => r.id === reply.id);
  assert.deepEqual(saved.feedbackIssues, [options[4]]);
  assert.equal(saved.message, "두 번째 장의 위쪽 여백을 확인해 주세요.");
  await mine();
  assert.deepEqual(await b.evaluate(card), {
    items: [options[4]],
    message: "추가 안내: 두 번째 장의 위쪽 여백을 확인해 주세요.",
  });
  await b.call("Page.reload");
  await b.waitFor("document.querySelector('.mobile-frame .tabs')!==null");
  await act(
    "document.querySelector('.mobile-frame .tabs button:last-child').click()",
  );
  assert.deepEqual(await b.evaluate(card), {
    items: [options[4]],
    message: "추가 안내: 두 번째 장의 위쪽 여백을 확인해 주세요.",
  });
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
    "W-10 PASS: basic reasons with/without message; no reasons disabled; other requires non-whitespace message; separate feedback fields; exact postman reasons/optional guidance; same-owner resubmission, archived feedback and reload; no real API/DB calls or console errors.",
  );
} finally {
  b.close();
}
