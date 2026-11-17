// Isolated local Chrome profile only. All images/analysis are synthetic.
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectBrowser } from "./browser-helpers.mjs";
const b = await connectBrowser();
const read = () =>
  b.evaluate("JSON.parse(localStorage.getItem('ongi.prototype.v1'))");
const act = async (code) => {
  await b.evaluate(code);
  await b.sleep(150);
};
const route = (path) => act(`location.hash=${JSON.stringify("#/" + path)}`);
const role = (id) => b.input('select[aria-label="시연 역할 전환"]', id);
const path = (box, folder, id) =>
  `staff/letters/${box}${folder ? `/folders/${folder}` : ""}${id ? `/letters/${id}` : ""}`;
const letter = async (id) => (await read()).letters.find((l) => l.id === id);
const waitAI = (id) =>
  b.waitFor(
    `JSON.parse(localStorage.getItem('ongi.prototype.v1')).letters.find(l=>l.id===${JSON.stringify(id)}).processing.aiStatus==='completed'`,
  );
const rows = () =>
  b.evaluate(
    "[...document.querySelectorAll('.quick-review-card,tbody tr')].map(r=>r.innerText)",
  );
const badge = (box) =>
  b.evaluate(
    `Number(document.querySelector('.nav-children a[href="#/staff/letters/${box}"] .badge').textContent)`,
  );
const selectByLabel = (label, value) =>
  act(
    `(()=>{const field=[...document.querySelectorAll('.toolbar label')].find(l=>l.querySelector('span')?.textContent===${JSON.stringify(label)});const e=field.querySelector('select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));})()`,
  );
const normal = async () => {
  await act(
    "document.querySelector('input[name=classification][value=normal]').click()",
  );
  await b.click("분류 확정");
  await b.click("최종 확정");
};
try {
  await b.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await b.call("Page.navigate", { url: "http://127.0.0.1:5173/dashboard/" });
  await b.sleep(650);
  await act(
    "Object.keys(localStorage).filter(k=>k.startsWith('ongi.prototype.')).forEach(k=>localStorage.removeItem(k));location.hash='#/staff/letters/all';location.reload()",
  );
  await b.sleep(650);
  await b.click("시연용 로그인");
  assert.equal(
    await b.evaluate("document.querySelector('.nav-children').children.length"),
    4,
  );
  assert.deepEqual(
    await b.evaluate(
      "[...document.querySelectorAll('.nav-children')].map(n=>n.children.length)",
    ),
    [4, 4],
  );
  assert.equal(
    await b.evaluate("document.querySelector('.demo-tools').open"),
    false,
    "demo tools start collapsed",
  );
  assert.equal(
    await b.evaluate("document.querySelector('.advanced-filters').open"),
    false,
    "advanced filters start collapsed",
  );
  assert.ok(
    await b.evaluate("document.querySelectorAll('main .stat').length<=4"),
  );
  assert.equal(
    await b.evaluate(
      "document.querySelectorAll('main .processing-summary').length",
    ),
    0,
    "no duplicate processing chips",
  );
  assert.ok(
    !(await b.evaluate("document.querySelector('thead').innerText")).includes(
      "신뢰도",
    ),
  );
  await role("volunteer");
  await b.click("시연용 인증");
  await b.click("시연용 로그인");
  await b.click("가상 편지 5통 준비 (첫 편지는 2장)");
  await b.click("5통 한 번에 보내기");
  await b.click("묶음 전송 확인");
  const s = await read(),
    folder = s.folders[0],
    batch = s.letters.filter((l) => l.folderId === folder.id);
  assert.equal(batch.length, 5);
  assert.equal(batch[0].pages.length, 2);
  await role("staff");
  await route(path("all", folder.id));
  assert.equal(
    (await rows()).length,
    5,
    "all inbox receives all five immediately",
  );
  await route(path("processing", folder.id));
  assert.equal((await rows()).length, 5);
  assert.equal(await badge("all"), s.letters.length);
  await b.screenshot(join(tmpdir(), "ongi-mailboxes-processing.png"));
  const held = batch[1].id;
  await route(path("processing", folder.id, held));
  assert.ok(
    await b.evaluate("document.querySelector('.document-canvas img').complete"),
  );
  await b.input(".detail-grid textarea", "분석 중 작성한 직원 메모");
  await b.click("보류");
  await b.input("dialog textarea", "합성 정보 추가 확인");
  await b.click("보류 저장");
  assert.equal((await letter(held)).status, "held");
  const heldAt = (await letter(held)).heldAt;
  await route(path("held", folder.id));
  assert.equal((await rows()).length, 1);
  assert.ok((await rows())[0].includes("합성 정보 추가 확인"));
  await b.call("Page.reload");
  await b.sleep(650);
  await waitAI(held);
  assert.equal(
    (await letter(held)).status,
    "held",
    "late AI keeps explicit hold",
  );
  assert.equal((await letter(held)).heldAt, heldAt);
  assert.equal(
    (await rows()).length,
    1,
    "held list stays live after analysis and refresh",
  );
  assert.equal(await badge("held"), 1);
  await b.openDemoTools();
  await b.click("＋7일 · 검토 기한 시연");
  await role("postman");
  await b.click("시연용 로그인");
  assert.ok(
    !(await b.evaluate("document.querySelector('main').innerText")).includes(
      held,
    ),
    "held letter is never offered to postman",
  );
  await role("staff");
  await route(path("review", folder.id));
  const reviewRows = await rows();
  assert.ok(reviewRows.some((r) => r.includes(batch[0].id)));
  await act(
    "[...document.querySelectorAll('.review-modes button')].find(b=>b.textContent.startsWith('정밀 검토')).click()",
  );
  assert.ok(
    (await rows()).some(
      (r) => r.includes(batch[2].id) && r.includes("판독 불가"),
    ),
  );
  assert.ok(!(await rows()).some((r) => r.includes(held)));
  await b.waitFor(
    `JSON.parse(localStorage.getItem('ongi.prototype.v1')).letters.find(l=>l.id===${JSON.stringify(batch[4].id)}).processing.aiStatus==='failed'`,
  );
  await route(path("processing", folder.id));
  assert.equal(
    (await rows()).length,
    0,
    "failed jobs move to staff detailed review",
  );
  await route(path("review", folder.id));
  await act(
    "[...document.querySelectorAll('.review-modes button')].find(b=>b.textContent.startsWith('정밀 검토')).click()",
  );
  await b.openAdvancedFilters();
  await selectByLabel("OCR 상태 필터", "failed");
  assert.equal((await rows()).length, 1);
  assert.ok((await rows())[0].includes(batch[3].id));
  await selectByLabel("OCR 상태 필터", "");
  await selectByLabel("AI 상태 필터", "failed");
  assert.equal((await rows()).length, 1);
  assert.ok((await rows())[0].includes(batch[4].id));
  await route(path("review", folder.id, batch[0].id));
  await b.click("보류");
  await b.input("dialog textarea", "같은 상세에서 보류 후 재개 시연");
  await b.click("보류 저장");
  await b.input(
    ".card.highlight label:nth-of-type(2) textarea",
    "보류 편집 후 보존할 메모",
  );
  await b.click("보류 메모 저장");
  await b.click("보류 해제 · 검토 재개");
  assert.equal(
    await b.evaluate("document.querySelector('.detail-grid textarea').value"),
    "보류 편집 후 보존할 메모",
    "resuming within the same route preserves saved notes in the classification form",
  );
  await normal();
  assert.equal((await letter(batch[0].id)).memo, "보류 편집 후 보존할 메모");
  await route(path("reply", folder.id));
  assert.equal((await rows()).length, 1);
  await selectByLabel("우체부 전달 상태", "available");
  assert.equal((await rows()).length, 1);
  await b.input(".toolbar input[type=search]", batch[0].id);
  assert.equal((await rows()).length, 1);
  await b.input(".toolbar input[type=search]", "no-match");
  assert.equal((await rows()).length, 0);
  await route(path("held", folder.id, held));
  // Fields use accessible labels; select through label text, independent of layout order.
  await act(
    "(()=>{const field=[...document.querySelectorAll('label')].find(l=>l.textContent.includes('보류 중 직원 메모'));const e=field.querySelector('textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,'직원 재검토 메모');e.dispatchEvent(new Event('input',{bubbles:true}));})()",
  );
  await b.click("보류 메모 저장");
  assert.equal((await letter(held)).memo, "직원 재검토 메모");
  assert.equal((await letter(held)).heldAt, heldAt);
  await b.click("보류 해제 · 검토 재개");
  assert.ok((await b.evaluate("location.hash")).includes("/review/"));
  assert.equal((await letter(held)).status, "pending");
  await route(path("review", folder.id));
  assert.ok((await rows()).some((r) => r.includes(held)));
  await route(path("review", folder.id, held));
  await normal();
  await route(path("reply", folder.id));
  assert.equal((await rows()).length, 2);
  await b.screenshot(join(tmpdir(), "ongi-mailboxes-reply.png"));
  await route(path("all"));
  await b.click("접수 폴더");
  assert.ok((await rows()).some((r) => r.includes(folder.id)));
  await act(
    `document.querySelectorAll('tbody button').forEach(b=>{if(b.textContent.includes(${JSON.stringify(folder.id)}))b.click()})`,
  );
  assert.equal((await rows()).length, 5);
  await route(path("all", folder.id, batch[0].id));
  assert.ok(
    (await b.evaluate("document.body.innerText")).includes("직원 일반 확정"),
  );
  await route("staff/meetings");
  assert.ok(
    (await b.evaluate("document.querySelector('main').innerText")).includes(
      "회의",
    ),
  );
  await route("staff/replies");
  assert.ok(
    (await b.evaluate("document.querySelector('main').innerText")).includes(
      "답장 검수",
    ),
  );
  assert.equal(
    (await rows()).length,
    (await read()).replies.length,
    "reply intake contains submitted replies only",
  );
  assert.ok(
    !(await b.evaluate("document.querySelector('thead').innerText")).includes(
      "직원 분류",
    ),
  );
  assert.ok(
    await b.evaluate("document.querySelectorAll('main .stat').length<=4"),
  );
  await route("staff/replies/feedback");
  assert.equal(
    (await rows()).length,
    2,
    "revision and rejection belong to reply feedback",
  );
  await route("staff/replies/review");
  await act(
    "[...document.querySelectorAll('.review-modes button')].find(b=>b.textContent.startsWith('정밀 검토')).click()",
  );
  assert.ok(
    (await rows()).some((r) => r.includes("판독 불가")),
    "unreadable replies are ready for direct staff review",
  );
  const passReply = (await read()).replies.find(
    (r) => r.status === "review" && r.recommendation === "pass",
  );
  await route(`staff/replies/${passReply.id}`);
  await act("document.querySelector('input[name=reply-decision]').click()");
  await b.click("처리 확정");
  await b.click("통과 최종 확정");
  await route("staff/replies/records");
  assert.ok((await rows()).some((r) => r.includes(passReply.letterId)));
  assert.equal(
    await b.evaluate(
      "Number(document.querySelector('a[href=\"#/staff/replies/records\"] .badge').textContent)",
    ),
    1,
  );
  const source = (await read()).letters.find(
    (l) => l.id === passReply.letterId,
  );
  await b.screenshot(join(tmpdir(), "ongi-mailboxes-records.png"));
  await route(path("all", source.folderId, source.id));
  assert.equal(
    await b.evaluate(
      `document.querySelector('a[href="#/staff/replies/${passReply.id}"]').textContent`,
    ),
    passReply.id,
  );
  await route(path("all"));
  await b.call("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await b.screenshot(join(tmpdir(), "ongi-mailboxes-mobile.png"));
  assert.ok(
    await b.evaluate(
      "document.querySelector('.nav-children a[aria-current=page]')!==null",
    ),
  );
  assert.equal(
    await b.evaluate("document.documentElement.scrollWidth > innerWidth"),
    false,
    "mobile layout stays within viewport",
  );
  assert.deepEqual(b.errors, []);
  assert.deepEqual(
    b.requests.filter(
      (u) => /^https?:/.test(u) && new URL(u).hostname !== "127.0.0.1",
    ),
    [],
  );
  assert.deepEqual(
    b.requests.filter(
      (u) => /^https?:/.test(u) && /\/v1\/|supabase|openai|anthropic/i.test(u),
    ),
    [],
  );
  console.log(
    JSON.stringify({
      passed: true,
      scenarios: [
        "5-letter immediate intake",
        "two workflow menus and live counts",
        "processing and failures",
        "hold through analysis/reload/+7 days",
        "postman exclusion",
        "manual confirmation",
        "hold memo and resume",
        "reply filters/search",
        "folder preservation",
        "meeting/review navigation",
        "mobile",
      ],
      errors: b.errors,
      externalRequests: 0,
    }),
  );
} finally {
  b.close();
}
