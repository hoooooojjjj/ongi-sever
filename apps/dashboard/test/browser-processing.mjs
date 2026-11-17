// Real browser, Mock processing only. Use the isolated Chrome profile on 9227.
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectBrowser } from "./browser-helpers.mjs";
const b = await connectBrowser();
let employee;
const state = () =>
  b.evaluate("JSON.parse(localStorage.getItem('ongi.prototype.v1'))");
const act = async (code, tab = b) => {
  await tab.evaluate(code);
  await tab.sleep(150);
};
const route = async (path, tab = b) =>
  act(`location.hash=${JSON.stringify("#/" + path)}`, tab);
async function until(read, predicate, label, timeout = 25000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const value = await read();
    if (predicate(value)) return value;
    await b.sleep(100);
  }
  throw new Error(`Timed out: ${label}`);
}
async function letter(id) {
  return (await state()).letters.find((l) => l.id === id);
}
async function reply(id) {
  return (await state()).replies.find((r) => r.id === id);
}
const role = (id) => b.input('select[aria-label="시연 역할 전환"]', id);
try {
  await b.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await b.call("Page.navigate", { url: "http://127.0.0.1:5173/dashboard/" });
  await b.sleep(700);
  await act(
    "Object.keys(localStorage).filter(k=>k.startsWith('ongi.prototype.')).forEach(k=>localStorage.removeItem(k));location.hash='#/staff/folders';location.reload()",
  );
  await b.sleep(700);
  await b.click("시연용 로그인");
  const target = await b.call("Target.createTarget", {
    url: "http://127.0.0.1:5173/dashboard/#/staff/folders",
  });
  employee = await connectBrowser(9227, target.targetId);
  await employee.sleep(600);
  await b.call("Page.bringToFront");
  await role("volunteer");
  await b.click("시연용 인증");
  await b.click("시연용 로그인");
  await b.click("가상 편지 5통 준비 (첫 편지는 2장)");
  await b.click("5통 한 번에 보내기");
  await b.click("묶음 전송 확인");
  let s = await state();
  const folder = s.folders[0];
  const batch = s.letters.filter((l) => l.folderId === folder.id);
  assert.equal(batch.length, 5);
  assert.equal(batch[0].pages.length, 2);
  assert.ok(
    batch.every(
      (l) =>
        l.processing.ocrStatus === "pending" &&
        l.processing.aiStatus === "pending" &&
        l.text === "" &&
        l.analysis.kind === "awaiting",
    ),
  );
  await until(
    () => employee.evaluate("document.body.innerText"),
    (t) => t.includes(folder.id),
    "second dashboard receives folder without refresh",
  );
  await role("staff");
  await route(`staff/folders/${folder.id}/letters/${batch[0].id}`);
  assert.ok(
    await b.evaluate("document.querySelector('.document-canvas img').complete"),
  );
  await b.click("텍스트 (가상 OCR)");
  await until(
    () => letter(batch[0].id),
    (l) => l.processing.ocrStatus === "completed",
    "OCR result",
  );
  assert.ok(
    await b.evaluate(
      "document.querySelector('.paper').innerText.includes('합성 사연')",
    ),
    "OCR arrives without resetting the selected text tab",
  );
  await b.input(".detail-grid textarea", "분석 전에 작성한 직원 메모");
  await until(
    () => letter(batch[0].id),
    (l) => l.processing.aiStatus === "processing",
    "AI processing after OCR",
  );
  await b.screenshot(join(tmpdir(), "ongi-async-detail-progress.png"));
  const jobsBefore = (await state()).letters
    .filter((l) => l.folderId === folder.id)
    .map((l) => l.processing.id);
  await employee.call("Page.reload");
  await employee.sleep(700);
  assert.deepEqual(
    (await state()).letters
      .filter((l) => l.folderId === folder.id)
      .map((l) => l.processing.id),
    jobsBefore,
    "refresh preserves job IDs",
  );
  await until(
    () => letter(batch[0].id),
    (l) => l.processing.aiStatus === "completed",
    "AI auto result in open detail",
  );
  await until(
    () => b.evaluate("document.querySelector('.detail-grid').innerText"),
    (t) => t.includes("AI 판단 완료"),
    "detail reflects event",
  );
  assert.equal(
    await b.evaluate("document.querySelector('.detail-grid textarea').value"),
    "분석 전에 작성한 직원 메모",
  );
  assert.equal(
    (await letter(batch[0].id)).status,
    "pending",
    "AI must not classify",
  );
  await until(
    state,
    (s) =>
      s.letters
        .filter((l) => l.folderId === folder.id)
        .every((l) =>
          ["completed", "failed", "skipped"].includes(l.processing.aiStatus),
        ),
    "all independent jobs terminate",
  );
  s = await state();
  const finished = s.letters.filter((l) => l.folderId === folder.id);
  assert.equal(finished[1].analysis.kind, "risk");
  assert.equal(finished[2].processing.ocrStatus, "unreadable");
  assert.equal(finished[2].processing.aiStatus, "skipped");
  assert.equal(finished[2].analysis.evidence.length, 0);
  assert.equal(finished[3].processing.ocrStatus, "failed");
  assert.equal(finished[4].processing.aiStatus, "failed");
  assert.ok(finished.every((l) => l.status === "pending"));
  await until(
    () =>
      employee.evaluate(
        `(()=>{const r=[...document.querySelectorAll('tbody tr')].find(r=>r.textContent.includes(${JSON.stringify(folder.id)}));return r?[...r.cells].map(c=>c.textContent):[];})()`,
      ),
    (cells) =>
      cells[3] === "5통" &&
      cells[4] === "0통" &&
      /검토 대기\s*5/.test(cells[5]),
    "live intake folder counts without duplicate processing chips",
  );
  await b.screenshot(join(tmpdir(), "ongi-async-detail-completed.png"));
  await act(
    "document.querySelector('input[name=classification][value=normal]').click()",
  );
  await b.click("분류 확정");
  await b.click("최종 확정");
  await role("postman");
  await b.click("시연용 로그인");
  await act(
    `(()=>{const card=[...document.querySelectorAll('.mobile-frame .card')].find(c=>c.textContent.includes(${JSON.stringify(batch[0].id)}));card.querySelector('button').click();})()`,
  );
  await b.click("이 편지에 답장할게요");
  assert.equal(
    (await state()).letters.find((l) => l.id === batch[0].id).status,
    "claimed",
  );
  await act(
    "document.querySelector('.mobile-frame .tabs button:last-child').click()",
  );
  await act(
    `(()=>{const c=[...document.querySelectorAll('.mobile-frame .card')].find(c=>c.textContent.includes(${JSON.stringify(batch[0].id)}));[...c.querySelectorAll('button')].find(x=>x.textContent==='내 답장 등록해서 보내기').click();})()`,
  );
  await b.click("시연용 샘플 이미지 추가");
  await b.click("시연용 샘플 이미지 추가");
  await act(
    "document.querySelector('dialog[open] .field input[type=checkbox]').click()",
  );
  await b.click("답장 보내기");
  await b.click("답장 제출 확인");
  await b.click("처음 화면으로");
  s = await state();
  const r = s.replies.find((r) => r.letterId === batch[0].id);
  assert.equal(r.pages.length, 2);
  assert.equal(r.status, "review");
  assert.equal(r.text, "");
  assert.notEqual(r.processing.aiStatus, "completed");
  await route("staff/replies/intake", employee);
  await until(
    () => employee.evaluate("document.querySelector('tbody').innerText"),
    (t) => t.includes(r.id),
    "submitted reply appears in reply intake",
  );
  await route("staff/replies/review", employee);
  assert.ok(
    !(
      await employee.evaluate(
        "document.querySelector('.quick-review-list').innerText",
      )
    ).includes(r.id),
    "pending technical analysis is not ready for staff review",
  );
  await route(`staff/replies/intake/items/${r.id}`, employee);
  await until(
    () => employee.evaluate("document.body.innerText"),
    (t) => t.includes(batch[0].id) && t.includes("OCR"),
    "reply appears immediately",
  );
  await until(
    () => reply(r.id),
    (r) => r.processing.ocrStatus === "completed",
    "reply OCR",
  );
  await until(
    () => reply(r.id),
    (r) => r.processing.aiStatus === "completed",
    "reply AI",
  );
  assert.equal((await reply(r.id)).status, "review");
  assert.equal((await reply(r.id)).approvedVersion, undefined);
  await until(
    () => employee.evaluate("document.body.innerText"),
    (t) => t.includes("AI 판단 완료"),
    "reply detail event",
  );
  await route("staff/replies/review", employee);
  assert.ok(
    (
      await employee.evaluate(
        "document.querySelector('.quick-review-list').innerText",
      )
    ).includes(r.id),
    "completed analysis enters the dedicated reply review queue",
  );
  await role("staff");
  await route(`staff/replies/review/items/${r.id}`);
  await act("document.querySelector('input[name=reply-decision]').click()");
  await b.click("처리 확정");
  await b.click("통과 최종 확정");
  assert.equal((await reply(r.id)).status, "shipping");
  await route("staff/replies/records", employee);
  assert.ok(
    (
      await employee.evaluate("document.querySelector('tbody').innerText")
    ).includes(r.id),
  );
  await route(`staff/folders/${folder.id}/letters/${batch[3].id}`);
  const oldJob = (await letter(batch[3].id)).processing.id;
  await b.click("OCR 재시도");
  assert.notEqual((await letter(batch[3].id)).processing.id, oldJob);
  await until(
    () => letter(batch[3].id),
    (l) => l.processing.aiStatus === "completed",
    "OCR failure retry",
  );
  assert.equal((await letter(batch[3].id)).status, "pending");
  await route(`staff/folders/${folder.id}/letters/${batch[4].id}`);
  const oldOcr = await letter(batch[4].id);
  await b.click("AI 재시도 · OCR 유지");
  assert.equal((await letter(batch[4].id)).text, oldOcr.text);
  assert.equal((await letter(batch[4].id)).processing.ocrStatus, "completed");
  await until(
    () => letter(batch[4].id),
    (l) => l.processing.aiStatus === "completed",
    "AI-only retry",
  );
  await route(`staff/folders/${folder.id}/letters/${batch[2].id}`);
  await act(
    "document.querySelector('.detail-grid input[type=checkbox]').click()",
  );
  await b.input(".detail-grid select", "가족");
  await act(
    "(()=>{const e=document.querySelectorAll('.detail-grid select')[1];e.value='없음';e.dispatchEvent(new Event('change',{bubbles:true}));})()",
  );
  await act(
    "document.querySelector('input[name=classification][value=normal]').click()",
  );
  await b.click("분류 확정");
  await b.click("최종 확정");
  assert.equal((await letter(batch[2].id)).status, "available");
  assert.equal((await letter(batch[2].id)).processing.aiStatus, "skipped");
  await b.click("OCR 재시도");
  await until(
    () => letter(batch[2].id),
    (l) => l.processing.aiStatus === "completed",
    "unreadable retry keeps staff classification",
  );
  assert.equal((await letter(batch[2].id)).analysis.kind, "normal");
  assert.equal((await letter(batch[2].id)).status, "available");
  assert.equal((await letter(batch[2].id)).category, "가족");
  assert.deepEqual(b.errors, []);
  assert.deepEqual(employee.errors, []);
  const external = [...b.requests, ...employee.requests].filter(
    (u) => /^https?:/.test(u) && !u.startsWith("http://127.0.0.1:5173/"),
  );
  assert.deepEqual(external, []);
  console.log(
    "Async browser PASS: immediate 5-letter intake, two-tab live counts, separate OCR/AI steps, open-detail text/result updates, refresh job continuity, unreadable/manual review, OCR/AI failure retries, postman reply intake/analysis and explicit staff approval. No external API calls or console errors.",
  );
} finally {
  if (employee) {
    await employee.call("Page.close").catch(() => {});
    employee.close();
  }
  b.close();
}
