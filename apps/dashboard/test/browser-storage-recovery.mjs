import { chromeExecutable } from "./browser-executable.mjs";
// Own temporary browser profile and Vite process; never connects to a user's tab.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { createServer } from "node:net";
import { connectBrowser } from "./browser-helpers.mjs";

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
async function until(check) {
  for (let i = 0; i < 100; i++) {
    try {
      const value = await check();
      if (value) return value;
    } catch {
      /* starting */
    }
    await pause(100);
  }
  throw new Error("Isolated browser/server did not become ready");
}
const port = await new Promise((done, fail) => {
  const server = createServer();
  server.once("error", fail);
  server.listen(0, "127.0.0.1", () => {
    const port = server.address().port;
    server.close(() => done(port));
  });
});
const base = `http://127.0.0.1:${port}`;
const url = `${base}/dashboard/`;
const key = "ongi.prototype.v1";
const profile = await mkdtemp(join(tmpdir(), "ongi-storage-recovery-"));
const vite = spawn(
  process.execPath,
  [
    resolve("node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    String(port),
    "--strictPort",
  ],
  {
    cwd: resolve("apps/dashboard"),
    stdio: "ignore",
    windowsHide: true,
  },
);
let chrome;
const tabs = [];
try {
  await until(async () => (await fetch(url)).ok);
  chrome = spawn(
    chromeExecutable,
    [
      "--headless=new",
      `--user-data-dir=${profile}`,
      "--remote-debugging-port=0",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-networking",
      "about:blank",
    ],
    { stdio: "ignore", windowsHide: true },
  );
  const debugPort = await until(async () =>
    Number(
      (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split(
        "\n",
      )[0],
    ),
  );
  const page = await connectBrowser(debugPort);
  tabs.push(page);
  await page.call("Page.addScriptToEvaluateOnNewDocument", {
    source: `if(location.origin===${JSON.stringify(base)}&&!sessionStorage.getItem('recovery-seeded')){localStorage.setItem(${JSON.stringify(key)},'{synthetic-broken-json');localStorage.setItem('ongi.prototype.reply-drafts','synthetic draft');sessionStorage.setItem('recovery-seeded','yes');}`,
  });
  await page.call("Page.navigate", { url });
  const blocked =
    "document.querySelector('h1')?.textContent==='시연 저장소 복구가 필요합니다'";
  await page.waitFor(blocked);
  await pause(1500);
  assert.equal(
    await page.evaluate(`localStorage.getItem('${key}')`),
    "{synthetic-broken-json",
  );
  await page.call("Page.reload");
  await page.waitFor(blocked);
  await page.click("저장 데이터 다시 읽기");
  assert.equal(
    await page.evaluate(`localStorage.getItem('${key}')`),
    "{synthetic-broken-json",
  );
  await page.click("시연 데이터 초기화…");
  await page.click("취소");
  assert.equal(
    await page.evaluate(`localStorage.getItem('${key}')`),
    "{synthetic-broken-json",
  );

  // A second role tab can restore a valid shared value and unblock the first.
  const target = await page.call("Target.createTarget", { url: "about:blank" });
  const other = await connectBrowser(debugPort, target.targetId);
  tabs.push(other);
  await other.call("Page.navigate", { url });
  await other.waitFor(blocked);
  const ids = await other.evaluate(
    `(async()=>{const {initialState}=await import('/dashboard/src/features/prototype/fixtures.ts');const s=initialState();localStorage.setItem('${key}',JSON.stringify(s));return s.letters.map(l=>l.id);})()`,
  );
  await page.waitFor(
    `!(${blocked}) && !!document.querySelector('.demo-banner')`,
  );
  assert.deepEqual(
    await page.evaluate(
      `JSON.parse(localStorage.getItem('${key}')).letters.map(l=>l.id)`,
    ),
    ids,
  );
  await page.call("Page.reload");
  await page.waitFor("!!document.querySelector('.demo-banner')");
  assert.deepEqual(
    await page.evaluate(
      `JSON.parse(localStorage.getItem('${key}')).letters.map(l=>l.id)`,
    ),
    ids,
  );

  // Runtime corruption in the other tab must stop the already-running provider.
  await other.evaluate(
    `localStorage.setItem('${key}','{runtime-synthetic-corruption')`,
  );
  await page.waitFor(blocked);
  await pause(1500);
  assert.equal(
    await page.evaluate(`localStorage.getItem('${key}')`),
    "{runtime-synthetic-corruption",
  );
  await page.click("시연 데이터 초기화…");
  await page.click("기존 저장값을 교체하고 초기화");
  await page.waitFor("!!document.querySelector('.demo-banner')");
  assert.ok(
    await page.evaluate(
      `JSON.parse(localStorage.getItem('${key}')).letters.length>0`,
    ),
  );
  assert.equal(
    await page.evaluate("localStorage.getItem('ongi.prototype.reply-drafts')"),
    "synthetic draft",
  );
  await other.waitFor("!!document.querySelector('.demo-banner')");

  // Denied access to the localStorage property cannot start an editable fallback.
  const deniedTarget = await page.call("Target.createTarget", {
    url: "about:blank",
  });
  const denied = await connectBrowser(debugPort, deniedTarget.targetId);
  tabs.push(denied);
  await denied.call("Page.addScriptToEvaluateOnNewDocument", {
    source:
      "const descriptor=Object.getOwnPropertyDescriptor(window,'localStorage');Object.defineProperty(window,'localStorage',{configurable:true,get(){throw new DOMException('synthetic denial','SecurityError')}});window.restoreSyntheticAccess=()=>{Object.defineProperty(window,'localStorage',descriptor);return true;};",
  });
  await denied.call("Page.navigate", { url });
  await denied.waitFor(blocked);
  await denied.evaluate("window.restoreSyntheticAccess()");
  await denied.click("저장 데이터 다시 읽기");
  await denied.waitFor("!!document.querySelector('.demo-banner')");
  assert.deepEqual(
    tabs.flatMap((t) => t.errors),
    [],
  );
  assert.ok(
    tabs
      .flatMap((t) => t.requests)
      .every(
        (request) => !/^https?:/.test(request) || request.startsWith(base),
      ),
  );
  console.log(
    "PASS: corrupt/reloaded data preserved; retry/cancel non-destructive; cross-tab recovery; confirmed reset; denied access recovery; no external requests",
  );
} finally {
  if (tabs[0]) await tabs[0].call("Browser.close").catch(() => {});
  for (const tab of tabs) tab.close();
  chrome?.kill();
  vite.kill();
  // Temporary isolated profile is retained; no recursive deletion of browser data.
}
