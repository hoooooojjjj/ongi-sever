// Additional browser checks; use only the isolated profile described in letter-prototype.md.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { connectBrowser } from "./browser-helpers.mjs";
const b = await connectBrowser();
const act = async (code) => {
  await b.evaluate(code);
  await b.sleep(180);
};
const state = () =>
  b.evaluate("JSON.parse(localStorage.getItem('ongi.prototype.v1'))");
try {
  await b.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await act("location.hash='#/staff/replies'");
  await b.openDemoTools();
  await b.click("합성 답장 4통 생성");
  await b.click("새 답장 불러오기");
  assert.equal((await state()).imports.includes("replies"), true);
  assert.ok(
    (await state()).letters.every((l) => l.analysis.confidence === null),
  );
  assert.ok((await state()).replies.every((r) => r.confidence === null));
  const archived = (await state()).replies.find(
    (r) => r.previousVersions.length > 0,
  );
  assert.ok(
    archived,
    "smoke scenario must preserve the previous reply version",
  );
  await act(
    `location.hash=${JSON.stringify("#/staff/replies/" + archived.id)}`,
  );
  assert.ok(
    (await b.evaluate("document.body.innerText")).includes(
      "수정 전 답장 버전 1개",
    ),
  );
  const s = await state();
  const unreadable = s.replies.find(
    (r) => r.status === "review" && r.recommendation === "unreadable",
  );
  await act(
    `location.hash=${JSON.stringify("#/staff/replies/" + unreadable.id)}`,
  );
  assert.equal(
    await b.evaluate(
      "[...document.querySelectorAll('button')].find(b=>b.textContent==='처리 확정').disabled",
    ),
    true,
  );
  await act(
    "document.querySelector('.detail-grid input[type=checkbox]').click()",
  );
  const selectors = await b.evaluate(
    "[...document.querySelectorAll('.detail-grid select')].length",
  );
  assert.equal(selectors, 4);
  for (let i = 0; i < 4; i++)
    await act(
      `(()=>{const s=document.querySelectorAll('.detail-grid select')[${i}];s.value='true';s.dispatchEvent(new Event('change',{bubbles:true}));})()`,
    );
  await act("document.querySelector('input[name=reply-decision]').click()");
  await b.click("처리 확정");
  await b.click("통과 최종 확정");
  assert.equal(
    (await state()).replies.find((r) => r.id === unreadable.id).status,
    "shipping",
  );
  await act("location.hash='#/staff/replies'");
  await act("document.querySelector('thead input[type=checkbox]').click()");
  await b.click("통과 추천 일괄 통과");
  await act(
    "document.querySelector('input[aria-label=\"선택 답장 사본과 근거 직접 확인\"]').click()",
  );
  await b.click("일괄 통과 확정");
  assert.equal(
    (await state()).replies.filter(
      (r) => r.status === "review" && r.recommendation === "pass",
    ).length,
    0,
  );
  await b.input('select[aria-label="시연 역할 전환"]', "volunteer");
  if (
    await b.evaluate(
      "document.querySelector('main h1')?.textContent?.includes('전송 완료')",
    )
  )
    await b.click("처음으로");
  await b.click("파일로 등록하기");
  await b.input("dialog[open] select", "흐림");
  await b.click("시연용 샘플 이미지 추가");
  assert.ok(
    (
      await b.evaluate("document.querySelector('dialog[open]').innerText")
    ).includes("모의 품질 확인"),
  );
  assert.equal(
    await b.evaluate(
      "document.querySelectorAll('dialog[open] .page-thumb').length",
    ),
    0,
  );
  await b.input("dialog[open] select", "정상");
  const png = join(tmpdir(), "ongi-upload-fixture.png");
  await writeFile(
    png,
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=",
      "base64",
    ),
  );
  const { root } = await b.call("DOM.getDocument");
  const { nodeId } = await b.call("DOM.querySelector", {
    nodeId: root.nodeId,
    selector: "dialog[open] input[type=file]",
  });
  await b.call("DOM.setFileInputFiles", { nodeId, files: [png] });
  await b.sleep(400);
  assert.equal(
    await b.evaluate(
      "document.querySelectorAll('dialog[open] .page-thumb').length",
    ),
    1,
  );
  await b.click("시연용 샘플 이미지 추가");
  await b.click("2장 묶어서 편지 한 통 저장");
  assert.ok(
    (
      await b.evaluate("document.querySelector('.mobile-frame').innerText")
    ).includes("촬영한 고민 편지 1통"),
  );
  await b.call("Page.reload");
  await b.sleep(600);
  assert.ok(
    (
      await b.evaluate("document.querySelector('.mobile-frame').innerText")
    ).includes("촬영한 고민 편지 1통"),
  );
  await b.openDemoTools();
  await b.click("시연 데이터 초기화");
  await b.click("초기화 확인");
  const reset = await state();
  assert.equal(reset.folders.length, 1);
  assert.deepEqual(reset.imports, []);
  assert.equal(
    await b.evaluate("localStorage.getItem('ongi.prototype.volunteer-draft')"),
    null,
  );
  await act("location.hash='#/staff/folders'");
  await b.input("input[type=search]", "절대없는폴더");
  assert.equal(
    await b.evaluate("document.querySelectorAll('tbody tr').length"),
    0,
  );
  await b.input("input[type=search]", "");
  assert.equal(
    await b.evaluate("document.querySelectorAll('tbody tr').length"),
    1,
  );
  assert.deepEqual(b.errors, []);
  const external = b.requests.filter(
    (u) => /^https?:/.test(u) && !u.startsWith("http://127.0.0.1:5173/"),
  );
  assert.deepEqual(external, []);
  console.log(
    "Browser details PASS: no uncalibrated confidence, previous reply version retained, reply import, manual unreadable evaluation, bulk staff decision, mock quality rejection, actual local PNG input, multi-page draft persistence, reset and empty search. No console errors or external API calls.",
  );
} finally {
  b.close();
}
