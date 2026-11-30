// W-04 visual and interaction checks in a disposable Mock Chrome profile.
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { connectBrowser } from "./browser-helpers.mjs";

const browser = await connectBrowser();
try {
  await browser.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await browser.call("Page.navigate", {
    url: "http://127.0.0.1:5173/dashboard/#/staff/letters/all",
  });
  await browser.waitFor("document.body.innerText.length > 0");
  if (
    await browser.evaluate("document.body.innerText.includes('시연용 로그인')")
  )
    await browser.click("시연용 로그인");
  await browser.waitFor("!!localStorage.getItem('ongi.prototype.v1')");
  const id = await browser.evaluate(`(()=>{
    const state=JSON.parse(localStorage.getItem('ongi.prototype.v1'));
    const letter=state.letters.find(item=>item.status==='pending'&&item.analysis.kind==='risk');
    if(!letter)throw new Error('Risk fixture missing');
    location.hash='#/staff/letters/all/letters/'+encodeURIComponent(letter.id);
    return letter.id;
  })()`);
  await browser.waitFor("!!document.querySelector('.review-detail-risk')");
  assert.ok(
    await browser.evaluate(
      "document.querySelector('.review-heading h1')?.textContent.includes('주소 추출 중..')",
    ),
  );
  assert.ok(
    await browser.evaluate(
      "document.querySelector('.review-letter-code')?.textContent.startsWith('W-')",
    ),
  );
  assert.ok(
    await browser.evaluate(
      "document.querySelector('.review-heading .review-chip')?.textContent.includes('수거')",
    ),
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('input[name=decision][value=risk]')?.checked",
    ),
    true,
  );
  assert.equal(
    await browser.evaluate(
      `(()=>{const state=JSON.parse(localStorage.getItem('ongi.prototype.v1'));return state.letters.find(item=>item.id===${JSON.stringify(id)})?.status})()`,
    ),
    "pending",
  );
  assert.equal(
    await browser.evaluate(
      "getComputedStyle(document.querySelector('.review-heading h1')).fontSize",
    ),
    "32px",
  );
  assert.equal(
    await browser.evaluate(
      "getComputedStyle(document.querySelector('.review-evidence-badge')).color",
    ),
    "rgb(255, 255, 255)",
  );
  await browser.screenshot(join(tmpdir(), "ongi-figma-w04-detail.png"));
  await browser.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1061,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await browser.sleep(150);
  await browser.screenshot(join(tmpdir(), "ongi-figma-w04-detail-full.png"));
  await browser.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await browser.click("촬영본");
  assert.equal(
    await browser.evaluate(
      "[...document.querySelectorAll('.review-document .tabs button')].find(item=>item.textContent==='촬영본')?.getAttribute('aria-pressed')",
    ),
    "true",
  );
  await browser.evaluate(
    "Element.prototype.scrollIntoView=function(){window.__focusedEvidence=this.textContent}",
  );
  await browser.evaluate(
    "document.querySelector('.review-evidence-link').click()",
  );
  await browser.waitFor(
    "[...document.querySelectorAll('.review-document .tabs button')].some(item=>item.textContent==='텍스트'&&item.getAttribute('aria-pressed')==='true')",
  );
  assert.ok(
    await browser.evaluate(
      "!!document.querySelector('.review-document mark.evidence-highlight')",
    ),
  );
  await browser.waitFor("!!window.__focusedEvidence");
  const firstLabel = await browser.evaluate(
    "document.querySelector('.review-category-label')?.getAttribute('aria-label')",
  );
  assert.ok(firstLabel?.endsWith(" 삭제"));
  assert.equal(
    await browser.evaluate(
      "[...document.querySelectorAll('.review-category-label img, .review-category-add img')].every(icon=>icon.complete&&icon.naturalWidth===12&&icon.getBoundingClientRect().width===12)",
    ),
    true,
  );
  await browser.evaluate(
    "document.querySelector('.review-category-label').click()",
  );
  assert.equal(
    await browser.evaluate(
      `!!document.querySelector('[aria-label=${JSON.stringify(firstLabel)}]')`,
    ),
    false,
  );
  await browser.click("라벨 추가");
  await browser.input(".review-label-editor input", "새 라벨");
  await browser.click("추가");
  assert.ok(
    await browser.evaluate(
      "!!document.querySelector('[aria-label=\"새 라벨 삭제\"]')",
    ),
  );
  await browser.call("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await browser.sleep(200);
  assert.ok(
    await browser.evaluate(
      "document.documentElement.scrollWidth <= window.innerWidth + 1",
    ),
  );
  await browser.screenshot(join(tmpdir(), "ongi-figma-w04-detail-mobile.png"));
  const normalId = await browser.evaluate(`(()=>{
    const key='ongi.prototype.v1';
    const state=JSON.parse(localStorage.getItem(key));
    const letter=state.letters.find(item=>item.id===${JSON.stringify(id)});
    letter.analysis={...letter.analysis,kind:'normal',confidence:76,riskSignals:[]};
    localStorage.setItem(key,JSON.stringify(state));
    location.reload();
    return letter.id;
  })()`);
  await browser.waitFor("!!document.querySelector('.review-detail-normal')");
  assert.equal(
    await browser.evaluate(
      "document.querySelector('input[name=decision][value=normal]')?.checked",
    ),
    true,
  );
  assert.equal(
    await browser.evaluate(
      "!!document.querySelector('.review-normal-summary') && !document.querySelector('.review-evidence-badge')",
    ),
    true,
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelectorAll('.review-normal-check').length",
    ),
    1,
  );
  assert.ok(
    await browser.evaluate(
      "document.documentElement.scrollWidth <= window.innerWidth + 1",
    ),
  );
  await browser.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1057,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await browser.sleep(150);
  await browser.screenshot(join(tmpdir(), "ongi-figma-w042-normal.png"));
  await browser.click("보류");
  await browser.waitFor(
    "!!document.querySelector('dialog.letter-hold-dialog[open]')",
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('dialog.letter-hold-dialog .primary')?.disabled",
    ),
    true,
  );
  await browser.click("기타");
  assert.equal(
    await browser.evaluate(
      "document.querySelector('dialog.letter-hold-dialog .primary')?.disabled",
    ),
    true,
  );
  await browser.input(
    "dialog.letter-hold-dialog textarea",
    "추가 확인이 필요합니다",
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('dialog.letter-hold-dialog .primary')?.disabled",
    ),
    false,
  );
  await browser.screenshot(join(tmpdir(), "ongi-figma-w043-hold.png"));
  await browser.click("취소");
  assert.equal(
    await browser.evaluate(
      "!!document.querySelector('dialog.letter-hold-dialog')",
    ),
    false,
  );
  const unreadableId = await browser.evaluate(`(()=>{
    const state=JSON.parse(localStorage.getItem('ongi.prototype.v1'));
    const letter=state.letters.find(item=>item.status==='pending'&&item.analysis.kind==='unreadable');
    if(!letter)throw new Error('Unreadable fixture missing');
    location.hash='#/staff/letters/all/letters/'+encodeURIComponent(letter.id);
    return letter.id;
  })()`);
  await browser.waitFor(
    "!!document.querySelector('.review-detail-unreadable')",
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.review-confidence') === null",
    ),
    true,
  );
  assert.ok(
    await browser.evaluate(
      "!!document.querySelector('.review-category-picker')",
    ),
  );
  assert.equal(
    await browser.evaluate(
      "[...document.querySelectorAll('input[name=decision]')].some(item=>item.checked)",
    ),
    false,
  );
  assert.equal(
    await browser.evaluate(
      "!!document.querySelector('.review-unreadable') && !document.querySelector('.review-confidence')",
    ),
    true,
  );
  assert.equal(
    await browser.evaluate(
      "document.querySelector('.document-ocr-disabled')?.textContent.includes('인식 실패')",
    ),
    true,
  );
  assert.ok(
    await browser.evaluate(
      "document.documentElement.scrollWidth <= window.innerWidth + 1",
    ),
  );
  await browser.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 910,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await browser.sleep(150);
  await browser.screenshot(join(tmpdir(), "ongi-figma-w05-unreadable.png"));
  console.log(`W-05 shared-detail regression PASS: ${unreadableId}`);
  assert.equal(
    browser.requests.some((url) => url.includes("/v1/")),
    false,
  );
  assert.deepEqual(browser.errors, []);
  console.log(`W-04 detail PASS: ${id}, header, evidence, labels, 1440/390`);
} finally {
  browser.close();
}
