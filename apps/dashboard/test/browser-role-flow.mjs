// Dedicated same-origin tabs; synthetic data only. Isolated Chrome profile on 9227.
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectBrowser } from "./browser-helpers.mjs";
const staff = await connectBrowser();
let volunteer, postman;
const state = () =>
  staff.evaluate("JSON.parse(localStorage.getItem('ongi.prototype.v1'))");
const act = async (tab, code) => {
  await tab.evaluate(code);
  await tab.sleep(150);
};
const route = (path) =>
  act(staff, "location.hash=" + JSON.stringify("#/" + path));
const letterPath = (box, folder, id) =>
  "staff/letters/" + box + "/folders/" + folder + (id ? "/letters/" + id : "");
const waitLetter = (id, test) =>
  staff.waitFor(
    "(()=>{const l=JSON.parse(localStorage.getItem('ongi.prototype.v1')).letters.find(l=>l.id===" +
      JSON.stringify(id) +
      ");return " +
      test +
      ";})()",
  );
const waitReply = (id, version) =>
  staff.waitFor(
    "(()=>{const r=JSON.parse(localStorage.getItem('ongi.prototype.v1')).replies.find(r=>r.id===" +
      JSON.stringify(id) +
      ");return r.version===" +
      version +
      "&&r.processing.aiStatus==='completed';})()",
  );
async function open(url, width) {
  const target = await staff.call("Target.createTarget", { url });
  const tab = await connectBrowser(9227, target.targetId);
  await tab.call("Emulation.setDeviceMetricsOverride", {
    width,
    height: width === 390 ? 844 : 1000,
    deviceScaleFactor: 1,
    mobile: width === 390,
  });
  await tab.waitFor("document.querySelector('main')!==null");
  return tab;
}
async function cardButton(tab, id, text) {
  await tab.call("Page.bringToFront");
  await act(
    tab,
    `(()=>{const c=[...document.querySelectorAll('.mobile-frame .card')].find(c=>c.textContent.includes(${JSON.stringify(id)}));const b=[...c.querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(text)});if(!b||b.disabled)throw new Error('Card action unavailable');b.click();})()`,
  );
}
async function sendReply(id, resubmission = false) {
  await cardButton(
    postman,
    id,
    resubmission ? "다시 등록해서 보내기" : "내 답장 등록해서 보내기",
  );
  await postman.click("시연용 샘플 이미지 추가");
  if (!resubmission) await postman.click("시연용 샘플 이미지 추가");
  await act(
    postman,
    "document.querySelector('dialog[open] .field input[type=checkbox]').click()",
  );
  await postman.click("답장 보내기");
  await postman.click("답장 제출 확인");
  await postman.click("처음 화면으로");
  await act(
    postman,
    "document.querySelector('.mobile-frame .tabs button:last-child').click()",
  );
}
try {
  await staff.call("Page.navigate", {
    url: "http://127.0.0.1:5173/dashboard/",
  });
  await staff.sleep(650);
  await act(
    staff,
    "Object.keys(localStorage).filter(k=>k.startsWith('ongi.prototype.')).forEach(k=>localStorage.removeItem(k));location.href='/dashboard/'",
  );
  await staff.sleep(650);
  await staff.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await staff.click("시연용 로그인");
  const initial = await state();
  await staff.click("새 접수 편지 불러오기");
  assert.equal((await state()).letters.length, initial.letters.length);
  assert.ok(
    (await staff.evaluate("document.querySelector('main').innerText")).includes(
      "새 접수 묶음이 없습니다",
    ),
  );
  volunteer = await open("http://127.0.0.1:5173/upload", 390);
  assert.equal(
    await volunteer.evaluate("location.pathname"),
    "/dashboard/upload/",
  );
  await volunteer.click("시연용 인증");
  await volunteer.click("시연용 로그인");
  await volunteer.input(".mobile-frame select", "부산");
  await volunteer.input(
    ".mobile-frame input[type=datetime-local]",
    "2026-11-17T10:30",
  );
  for (let i = 0; i < 3; i++) {
    await volunteer.click("파일로 등록하기");
    await volunteer.click("시연용 샘플 이미지 추가");
    if (i === 0) await volunteer.click("시연용 샘플 이미지 추가");
    await volunteer.click((i === 0 ? 2 : 1) + "장 묶어서 편지 한 통 저장");
  }
  const draft = await volunteer.evaluate(
    "JSON.parse(localStorage.getItem('ongi.prototype.volunteer-draft'))",
  );
  const ids = draft.letters.map((l) => l.id);
  assert.equal(ids.length, 3);
  await volunteer.click("3통 한 번에 보내기");
  let s = await state();
  const folder = s.folders.find(
    (f) => f.region === "부산" && f.volunteer === "시연 봉사자",
  );
  assert.ok(folder);
  assert.equal(s.letters.length, initial.letters.length + 3);
  assert.deepEqual(
    s.letters.filter((l) => l.folderId === folder.id).map((l) => l.id),
    ids,
  );
  assert.equal(s.letters.find((l) => l.id === ids[0]).pages.length, 2);
  await staff.waitFor(
    `document.querySelector('table[aria-label="접수 폴더 목록"] tbody').innerText.includes(${JSON.stringify(folder.id)})`,
  );
  assert.equal(
    (await state()).letters.find((l) => l.id === ids[0]).decision,
    undefined,
  );
  const jobs = ids.map(
    (id) => s.letters.find((l) => l.id === id).processing.id,
  );
  await staff.click("새 접수 편지 불러오기");
  await staff.click("새 접수 편지 불러오기");
  s = await state();
  assert.equal(s.letters.length, initial.letters.length + 3);
  assert.equal(s.folders.length, initial.folders.length + 1);
  assert.deepEqual(
    ids.map((id) => s.letters.find((l) => l.id === id).processing.id),
    jobs,
  );
  assert.ok(s.inbox.folderIds.includes(folder.id));
  assert.ok(!s.imports.includes("letters"));
  await staff.click(folder.id);
  assert.ok(
    (
      await staff.evaluate("document.querySelector('tbody').innerText")
    ).includes(ids[0]),
  );
  await volunteer.call("Page.reload");
  await volunteer.waitFor(
    "document.querySelector('main h1')?.textContent==='3통 전송 완료'",
  );
  assert.ok(
    !(
      await volunteer.evaluate("document.querySelector('main').innerText")
    ).includes(ids[0]),
  );
  await volunteer.screenshot(join(tmpdir(), "ongi-role-upload-complete.png"));
  await route(letterPath("all", folder.id, ids[2]));
  await staff.click("보류");
  await staff.input("dialog textarea", "합성 확인을 기다리는 편지");
  await staff.click("보류 저장");
  for (const id of ids.slice(0, 2)) {
    await waitLetter(id, "l.processing.aiStatus==='completed'");
    await route(letterPath("review", folder.id, id));
    await act(
      staff,
      "document.querySelector('input[name=classification][value=normal]').click()",
    );
    await staff.click("분류 확정");
    await staff.click("최종 확정");
  }
  postman = await open("http://127.0.0.1:5173/postman", 390);
  assert.equal(
    await postman.evaluate("location.pathname"),
    "/dashboard/postman/",
  );
  await postman.click("시연용 로그인");
  const choice = await postman.evaluate(
    "document.querySelector('.mobile-frame').innerText",
  );
  assert.ok(
    choice.includes(ids[0]) &&
      choice.includes(ids[1]) &&
      !choice.includes(ids[2]),
  );
  await cardButton(postman, ids[0], "편지 확인·선택");
  assert.equal(
    await postman.evaluate(
      "document.querySelectorAll('.document-canvas').length",
    ),
    0,
    "original remains hidden before choosing the letter",
  );
  await postman.click("내 답장함에 담기");
  await postman.click("내 답장함으로 가기");
  assert.equal(
    (await state()).letters.find((l) => l.id === ids[0]).status,
    "claimed",
  );
  assert.ok(
    !(await postman.evaluate("document.body.innerText")).includes(
      "직원 배정 확인 대기",
    ),
  );
  await postman.waitFor(
    `(()=>{const c=[...document.querySelectorAll('.mobile-frame .card')].find(c=>c.textContent.includes(${JSON.stringify(ids[0])}));return [...c.querySelectorAll('button')].some(b=>b.textContent==='내 답장 등록해서 보내기');})()`,
  );
  await sendReply(ids[0]);
  s = await state();
  let reply = s.replies.find((r) => r.letterId === ids[0]);
  assert.equal(reply.pages.length, 2);
  assert.equal(reply.processing.aiStatus, "pending");
  await route("staff/replies/intake");
  await staff.waitFor(
    `document.querySelector('tbody').innerText.includes(${JSON.stringify(reply.id)})`,
  );
  const replyCount = s.replies.length,
    job = reply.processing.id;
  await staff.click("새 답장 불러오기");
  await staff.click("새 답장 불러오기");
  s = await state();
  assert.equal(s.replies.length, replyCount);
  assert.equal(s.replies.find((r) => r.id === reply.id).processing.id, job);
  assert.equal(s.inbox.replyVersions[reply.id], 1);
  await route("staff/replies/intake/items/" + reply.id);
  await waitReply(reply.id, 1);
  await route("staff/replies/review");
  assert.ok(
    (
      await staff.evaluate(
        "document.querySelector('.quick-review-list').innerText",
      )
    ).includes(reply.id),
  );
  await route("staff/replies/review/items/" + reply.id);
  await act(
    staff,
    "document.querySelectorAll('input[name=reply-decision]')[1].click()",
  );
  await staff.click("처리 확정");
  await act(
    staff,
    "document.querySelector('dialog[open] input[type=checkbox]').click()",
  );
  await staff.input(
    "dialog[open] textarea",
    "합성 수정 요청: 마지막 장을 확인해 주세요.",
  );
  await staff.click("수정 요청 보내기");
  await postman.waitFor(
    "document.querySelector('.mobile-frame').innerText.includes('합성 수정 요청')",
  );
  await sendReply(ids[0], true);
  s = await state();
  reply = s.replies.find((r) => r.id === reply.id);
  assert.equal(reply.version, 2);
  assert.equal(
    reply.previousVersions[0].message,
    "합성 수정 요청: 마지막 장을 확인해 주세요.",
  );
  await route("staff/replies/intake");
  await staff.waitFor(
    "document.querySelector('tbody').innerText.includes('새 수정본')",
  );
  await staff.click("새 답장 불러오기");
  assert.equal((await state()).inbox.replyVersions[reply.id], 2);
  await waitReply(reply.id, 2);
  await route("staff/replies/review/items/" + reply.id);
  await act(
    staff,
    "document.querySelector('input[name=reply-decision]').click()",
  );
  await staff.click("처리 확정");
  await staff.click("통과 최종 확정");
  await postman.waitFor(
    "document.querySelector('.mobile-frame').innerText.includes('발송 대기')",
  );
  await route("staff/replies/records");
  assert.ok(
    (
      await staff.evaluate("document.querySelector('tbody').innerText")
    ).includes(reply.id),
  );
  await staff.screenshot(join(tmpdir(), "ongi-role-staff-reply-records.png"));
  await postman.screenshot(join(tmpdir(), "ongi-role-postman-complete.png"));
  s = await state();
  assert.equal(s.replies.find((r) => r.id === reply.id).approvedVersion, 2);
  assert.equal(s.letters.find((l) => l.id === ids[0]).decision, "normal");
  assert.equal(s.letters.find((l) => l.id === ids[2]).status, "held");
  const session = await staff.evaluate(
    "JSON.parse(localStorage.getItem('ongi.prototype.session'))",
  );
  assert.equal(session.staff, true);
  assert.ok(
    session.volunteer && session.postman,
    "independent role logins do not erase each other",
  );
  for (const tab of [staff, volunteer, postman]) {
    assert.deepEqual(tab.errors, []);
    assert.deepEqual(
      tab.requests.filter(
        (u) =>
          /^https?:/.test(u) &&
          (!u.startsWith("http://127.0.0.1:5173/") || /\/v1\//.test(u)),
      ),
      [],
    );
  }
  for (const tab of [volunteer, postman])
    assert.equal(
      await tab.evaluate("document.documentElement.scrollWidth>innerWidth"),
      false,
    );
  await staff.call("Page.reload");
  await staff.waitFor(
    "document.querySelector('h1')?.textContent==='답장 검수' && document.querySelector('[role=tab][aria-selected=true]')?.textContent.includes('처리 완료')",
  );
  assert.ok(
    (
      await staff.evaluate("document.querySelector('tbody').innerText")
    ).includes(reply.id),
  );
  console.log(
    "Role flow PASS: 3 mobile uploads, stable IDs/pages/receipt after refresh, existing-data intake only, asynchronous stages, hold, manual classification/immediate self-selection, separate mobile postman, reply query, revision/resubmit/pass, same-origin live tabs, persisted records; no external API calls.",
  );
} finally {
  for (const tab of [volunteer, postman])
    if (tab) {
      await tab.call("Page.close").catch(() => {});
      tab.close();
    }
  staff.close();
}
