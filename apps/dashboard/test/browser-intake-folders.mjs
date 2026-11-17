// Isolated Chrome profile on 9227 only; all uploads and OCR/AI data are synthetic.
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectBrowser } from "./browser-helpers.mjs";
const staff = await connectBrowser();
let volunteer;
const state = () =>
  staff.evaluate("JSON.parse(localStorage.getItem('ongi.prototype.v1'))");
const act = async (tab, code) => {
  await tab.call("Page.bringToFront");
  await tab.evaluate(code);
  await tab.sleep(150);
};
const route = (path) =>
  act(staff, `location.hash=${JSON.stringify("#/" + path)}`);
const rows = () =>
  staff.evaluate(
    "[...document.querySelectorAll('tbody tr')].map(r=>r.innerText)",
  );
const folderPath = (id) => "staff/letters/all/folders/" + id;
const readFolder = (id) =>
  staff.evaluate(
    `(()=>{const row=[...document.querySelectorAll('tbody tr')].find(r=>r.textContent.includes(${JSON.stringify(id)}));return row?[...row.cells].map(c=>c.innerText):null;})()`,
  );
const openLetter = async (id) =>
  act(
    staff,
    `(()=>{const row=[...document.querySelectorAll('tbody tr')].find(r=>r.textContent.includes(${JSON.stringify(id)}));[...row.querySelectorAll('button')].find(b=>b.textContent==='편지 열기').click();})()`,
  );
async function upload(region, name, count) {
  await volunteer.input(".login-wrap input:not([type])", name);
  await volunteer.click("시연용 인증");
  await volunteer.click("시연용 로그인");
  await volunteer.input(".mobile-frame select", region);
  await volunteer.input(
    ".mobile-frame input[type=datetime-local]",
    "2026-11-17T10:30",
  );
  if (count === 5) await volunteer.click("가상 편지 5통 준비 (첫 편지는 2장)");
  else
    for (let i = 0; i < count; i++) {
      await volunteer.click("＋ 고민 편지 등록");
      await volunteer.click("시연용 샘플 이미지 추가");
      await volunteer.click("1장 묶어서 편지 한 통 저장");
    }
  await volunteer.click(`${count}통 한 번에 보내기`);
  await volunteer.click("묶음 전송 확인");
  const s = await state();
  const folder = s.folders.find((f) => f.volunteer === name);
  assert.ok(folder);
  const letters = s.letters.filter((l) => l.folderId === folder.id);
  assert.equal(letters.length, count);
  return { folder, letters };
}
try {
  await staff.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await staff.call("Page.navigate", {
    url: "http://127.0.0.1:5173/dashboard/",
  });
  await staff.waitFor("document.querySelector('main')!==null");
  // Only this disposable test profile's demo state is initialized.
  await act(
    staff,
    "Object.keys(localStorage).filter(k=>k.startsWith('ongi.prototype.')).forEach(k=>localStorage.removeItem(k));location.href='/dashboard/'",
  );
  await staff.click("시연용 로그인");
  assert.ok(
    await staff.evaluate(
      "!!document.querySelector('table[aria-label=\"접수 폴더 목록\"]')",
    ),
    "folder list is the default",
  );
  const initial = await state();
  const target = await staff.call("Target.createTarget", {
    url: "http://127.0.0.1:5173/upload",
  });
  volunteer = await connectBrowser(9227, target.targetId);
  await volunteer.call("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await volunteer.waitFor("document.querySelector('.login-wrap')!==null");
  const seoul = await upload("서울", "합성 봉사자 A", 5);
  await staff.waitFor(
    `document.querySelector('tbody').innerText.includes(${JSON.stringify(seoul.folder.id)})`,
  );
  let cells = await readFolder(seoul.folder.id);
  assert.ok(cells[0].includes("새 접수"));
  assert.ok(cells[2].includes("합성 봉사자 A"));
  assert.equal(cells[3], "5통");
  assert.ok(Number(cells[4].replace("통", "")) > 0);
  await staff.click(seoul.folder.id);
  assert.equal((await rows()).length, 5);
  await openLetter(seoul.letters[0].id);
  assert.ok(
    await staff.evaluate(
      "document.querySelector('.document-canvas img').complete",
    ),
  );
  await staff.click("← 폴더 편지 목록");
  assert.equal((await rows()).length, 5);
  assert.ok((await staff.evaluate("location.hash")).includes(seoul.folder.id));
  await staff.click("접수 현황으로");
  await staff.waitFor(
    "document.querySelector('table[aria-label=\"접수 폴더 목록\"]')!==null",
  );
  // A different volunteer creates another upload folder in the same shared store.
  await volunteer.click("처음으로");
  await volunteer.click("로그아웃");
  const daegu = await upload("대구", "합성 봉사자 B", 3);
  assert.notEqual(daegu.folder.id, seoul.folder.id);
  await staff.waitFor(
    `document.querySelector('tbody').innerText.includes(${JSON.stringify(daegu.folder.id)})`,
  );
  assert.ok(
    (await rows())[0].includes(daegu.folder.id),
    "newest batch first with equal demo timestamps",
  );
  const beforeQuery = await state();
  const jobs = beforeQuery.letters.map((l) => l.processing.id);
  await staff.click("새 접수 편지 불러오기");
  await staff.click("새 접수 편지 불러오기");
  assert.equal((await state()).folders.length, initial.folders.length + 2);
  assert.equal((await state()).letters.length, initial.letters.length + 8);
  assert.deepEqual(
    (await state()).letters.map((l) => l.processing.id),
    jobs,
  );
  assert.ok((await readFolder(seoul.folder.id))[0].includes("확인함"));
  await staff.input(".toolbar input[type=search]", "합성 봉사자 A");
  assert.equal((await rows()).length, 1);
  await staff.click(seoul.folder.id);
  assert.equal(
    (await rows()).length,
    5,
    "folder metadata search does not hide member letters after opening",
  );
  await openLetter(seoul.letters[0].id);
  await staff.click("보류");
  await staff.input("dialog textarea", "묶음 시연 보류");
  await staff.click("보류 저장");
  await staff.click("← 폴더 편지 목록");
  assert.ok(
    (await rows()).some(
      (r) => r.includes(seoul.letters[0].id) && r.includes("직원 보류"),
    ),
  );
  await route("staff/letters/held");
  assert.ok((await rows()).some((r) => r.includes(seoul.letters[0].id)));
  await route(folderPath(daegu.folder.id));
  assert.equal((await rows()).length, 3);
  assert.ok(
    (await rows()).every((r) => daegu.letters.some((l) => r.includes(l.id))),
  );
  await staff.waitFor(
    `JSON.parse(localStorage.getItem('ongi.prototype.v1')).letters.find(l=>l.id===${JSON.stringify(daegu.letters[0].id)}).processing.aiStatus==='completed'`,
  );
  await staff.input(".toolbar input[type=search]", daegu.letters[0].id);
  await act(
    staff,
    "document.querySelector('input[aria-label=\"분류 가능한 편지 전체 선택\"]').click()",
  );
  await staff.click("일반 편지로 확정");
  await act(
    staff,
    "document.querySelector('input[aria-label=\"선택 편지 사본과 근거 직접 확인\"]').click()",
  );
  await staff.click("일괄 분류 확정");
  const classified = (await state()).letters.find(
    (l) => l.id === daegu.letters[0].id,
  );
  assert.equal(classified.status, "available");
  assert.equal(classified.folderId, daegu.folder.id);
  assert.equal(
    (await state()).letters.find((l) => l.id === seoul.letters[0].id).status,
    "held",
  );
  await route("staff/letters/all");
  await staff.waitFor(
    `(()=>{const row=[...document.querySelectorAll('tbody tr')].find(r=>r.textContent.includes(${JSON.stringify(seoul.folder.id)}));return row?.cells[4].textContent==='0통';})()`,
  );
  cells = await readFolder(seoul.folder.id);
  assert.ok(
    cells[5].includes("보류 1") && cells[5].includes("분류 완료 0"),
    "AI completion is not staff completion",
  );
  assert.ok((await readFolder(daegu.folder.id))[5].includes("분류 완료 1"));
  // Deadline sorting does not publish or classify anything.
  await act(
    staff,
    "(()=>{const field=[...document.querySelectorAll('.toolbar label')].find(l=>l.querySelector('span')?.textContent==='정렬');const e=field.querySelector('select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'deadline');e.dispatchEvent(new Event('change',{bubbles:true}));})()",
  );
  await staff.screenshot(join(tmpdir(), "ongi-intake-folders.png"));
  await staff.call("Page.reload");
  await staff.waitFor(
    "document.querySelector('table[aria-label=\"접수 폴더 목록\"]')!==null",
  );
  await staff.click(daegu.folder.id);
  await staff.screenshot(join(tmpdir(), "ongi-intake-folder-detail.png"));
  await staff.input('select[aria-label="시연 역할 전환"]', "postman");
  await staff.click("시연용 로그인");
  const choices = await staff.evaluate(
    "document.querySelector('.mobile-frame').innerText",
  );
  assert.ok(choices.includes(classified.id));
  assert.ok(!choices.includes(seoul.letters[0].id));
  assert.ok(!choices.includes(daegu.letters[1].id));
  for (const tab of [staff, volunteer]) {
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
  console.log(
    "Folders PASS: A/Seoul 5 + B/Daegu 3 mobile uploads; separate new folders, live counts, no duplicate intake/jobs, volunteer search, scoped folder/letter/back flow, hold retained, scoped bulk normal decision, postman eligibility, reload and deadline sorting; no external API/DB calls.",
  );
} finally {
  if (volunteer) {
    await volunteer.call("Page.close").catch(() => {});
    volunteer.close();
  }
  staff.close();
}
