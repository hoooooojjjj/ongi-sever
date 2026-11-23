import sharp from "sharp";
import { randomUUID } from "node:crypto";
// Own temporary browser, synthetic in-memory API. Never calls external OCR/Gemini/DB.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "node:net";
import { chromeExecutable } from "./browser-executable.mjs";
import { connectBrowser } from "./browser-helpers.mjs";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function wait(fn) {
  for (let i = 0; i < 150; i++) {
    try {
      const v = await fn();
      if (v) return v;
    } catch {}
    await sleep(100);
  }
  throw new Error("MVP browser readiness timeout");
}
const port = await new Promise((resolve) => {
  const s = createServer();
  s.listen(0, "127.0.0.1", () => {
    const p = s.address().port;
    s.close(() => resolve(p));
  });
});
const api = spawn(
  process.execPath,
  ["--import", "tsx", "apps/api/test/mvp-browser-server.ts"],
  {
    stdio: ["ignore", "pipe", "inherit"],
    env: { ...process.env, BROWSER_WEB_ORIGIN: `http://127.0.0.1:${port}` },
  },
);
let apiOutput = "";
api.stdout.on("data", (b) => {
  apiOutput += b;
});
let vite, chrome, tab;
const base = `http://127.0.0.1:${port}`,
  profile = await mkdtemp(join(tmpdir(), "ongi-mvp-browser-"));
try {
  const apiPort = await wait(() => {
    try {
      return JSON.parse(apiOutput.trim()).port;
    } catch {
      return undefined;
    }
  });
  vite = spawn(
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
      env: {
        ...process.env,
        DASHBOARD_API_TARGET: `http://127.0.0.1:${apiPort}`,
        VITE_API_BASE_URL: `http://127.0.0.1:${apiPort}`,
        VITE_APP_BASE_PATH: "/",
      },
      stdio: "ignore",
    },
  );
  await wait(async () => (await fetch(base + "/dashboard/")).ok);
  chrome = spawn(
    chromeExecutable,
    [
      "--headless=new",
      `--user-data-dir=${profile}`,
      "--remote-debugging-port=0",
      "--no-first-run",
      "--no-default-browser-check",
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  const debug = await wait(async () =>
    Number(
      (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split(
        "\n",
      )[0],
    ),
  );
  tab = await connectBrowser(debug);
  await tab.call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await tab.call("Page.navigate", {
    url: base + "/dashboard/?backend=api#/intake",
  });
  await tab.waitFor(
    "!!document.querySelector('textarea[aria-label=\"임시 테스트용 텍스트\"]')",
  );
  await tab.evaluate(
    `(()=>{const save=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='ongi.prototype.volunteer-draft'||key==='ongi.prototype.reply-drafts')throw new DOMException('Synthetic quota','QuotaExceededError');return save.call(this,key,value);};})()`,
  );
  await tab.input(
    'textarea[aria-label="임시 테스트용 텍스트"]',
    "친구와 다퉈서 마음이 무거워요. (합성)",
  );
  await tab.click("접수 · OCR/AI 분석");
  const snapshot = () =>
    fetch(`http://127.0.0.1:${apiPort}/v1/dashboard/mvp/snapshot`).then((r) =>
      r.json(),
    );
  let view = await wait(async () => {
    const s = await snapshot();
    return s.state.letters[0]?.processing.aiStatus === "completed"
      ? s
      : undefined;
  });
  const l = view.state.letters[0];
  await tab.call("Page.navigate", {
    url:
      base +
      `/dashboard/#/staff/letters/review/folders/${l.folderId}/letters/${l.id}`,
  });
  await tab.waitFor(
    "!!document.querySelector('input[name=classification][value=normal]')",
  );
  await tab.evaluate(
    "document.querySelector('input[name=classification][value=normal]').click()",
  );
  await tab.click("분류 확정");
  await tab.click("최종 확정");
  await wait(
    async () => (await snapshot()).state.letters[0].status === "available",
  );
  await tab.call("Page.navigate", {
    url: base + "/dashboard/postman/?backend=api",
  });
  await tab.click("시연 우체부 가");
  assert.equal(
    await tab.evaluate(
      "!!document.querySelector('[aria-label=\"시연 역할 전환\"]')",
    ),
    false,
  );
  await tab.click("편지 확인·선택");
  await tab.click("내 답장함에 담기");
  await tab.click("내 답장함으로 가기");
  await tab.click("내 답장 등록해서 보내기");
  await tab.input(
    'textarea[aria-label="임시 테스트용 텍스트"]',
    "마음을 나누어 주셔서 고맙습니다. (합성)",
  );
  await tab.evaluate(
    "document.querySelector('dialog[open] .field input[type=checkbox]').click()",
  );
  await tab.click("답장 보내기");
  await tab.click("답장 제출 확인");
  view = await wait(async () => {
    const s = await snapshot();
    return s.state.replies[0]?.processing.aiStatus === "completed"
      ? s
      : undefined;
  });
  const reply = view.state.replies[0];
  await tab.call("Page.navigate", {
    url: base + `/dashboard/#/staff/replies/${reply.id}`,
  });
  await tab.waitFor("!!document.querySelector('input[name=reply-decision]')");
  await tab.evaluate(
    "document.querySelector('input[name=reply-decision]').click()",
  );
  await tab.click("처리 확정");
  await tab.click("통과 최종 확정");
  await wait(
    async () => (await snapshot()).state.letters[0].status === "shipping",
  );
  assert.equal((await snapshot()).documents.length, 2);
  assert.equal((await snapshot()).runs.length, 3);
  await tab.screenshot(join(tmpdir(), "ongi-mvp-api-review.png"));
  assert.deepEqual(tab.errors, []);
  // Validate real multipart decoding/image validation and ordered photo OCR through the synthetic gateway.
  const png = await sharp({
    create: { width: 640, height: 640, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  const photoPages = [];
  for (let i = 0; i < 2; i++) {
    const form = new FormData();
    form.append(
      "file",
      new Blob([png], { type: "image/png" }),
      `page-${i + 1}.png`,
    );
    const response = await fetch(
      `http://127.0.0.1:${apiPort}/v1/dashboard/mvp/assets`,
      {
        method: "POST",
        headers: { "Idempotency-Key": randomUUID() },
        body: form,
      },
    );
    assert.equal(response.status, 201);
    photoPages.push(await response.json());
  }
  const receiptResponse = await fetch(
    `http://127.0.0.1:${apiPort}/v1/dashboard/mvp/commands/intake`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actor: "volunteer",
        requestId: randomUUID(),
        versions: {},
        args: {
          region: "서울",
          collectedAt: new Date().toISOString(),
          volunteer: "합성 사진 테스트",
          letters: [{ content: { pages: photoPages } }],
        },
      }),
    },
  );
  assert.equal(receiptResponse.status, 200);
  const photoId = (await receiptResponse.json()).letterIds[0];
  const photo = await wait(async () => {
    const s = await snapshot();
    const l = s.state.letters.find((l) => l.id === photoId);
    return l?.processing.aiStatus === "completed" ? l : undefined;
  });
  assert.equal(photo.pages.length, 2);
  assert.match(photo.text, /OCR 1/);
  assert.match(photo.text, /OCR 2/);
  console.log(
    "PASS: API-mode browser intake → independent analyses → classification → claim → text reply → rewrite → staff pass + multipart two-page photo OCR; synthetic server only",
  );
} finally {
  if (tab) {
    await tab.call("Browser.close").catch(() => {});
    tab.close();
  }
  chrome?.kill();
  vite?.kill();
  api.kill();
}
