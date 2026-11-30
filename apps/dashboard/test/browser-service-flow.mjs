import { chromeExecutable } from "./browser-executable.mjs";
// Reuse existing journeys against an owned temporary profile and private ports.
// Only server/CDP addresses are substituted; existing assertions remain intact.
import { spawn } from "node:child_process";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createServer } from "node:net";
import { connectBrowser } from "./browser-helpers.mjs";

const defaults = [
  "browser-role-flow.mjs",
  "browser-smoke.mjs",
  "browser-quick-review.mjs",
];
const allowed = new Set([
  ...defaults,
  "browser-details.mjs",
  "browser-processing.mjs",
  "browser-policy-smoke.mjs",
  "browser-figma-list-entrypoints.mjs",
  "browser-letter-result.mjs",
  "browser-completed-letters.mjs",
  "browser-w04-detail.mjs",
  "browser-reply-figma.mjs",
  "browser-meeting-list.mjs",
]);
const journeys = process.argv.length > 2 ? process.argv.slice(2) : defaults;
if (journeys.some((name) => !allowed.has(name)))
  throw new Error("Unknown isolated browser journey");

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
async function ready(check) {
  for (let i = 0; i < 100; i++) {
    try {
      const value = await check();
      if (value) return value;
    } catch {
      /* starting */
    }
    await pause(100);
  }
  throw new Error("Isolated service-flow browser/server did not start");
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
const profile = await mkdtemp(join(tmpdir(), "ongi-service-flow-"));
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
  { cwd: resolve("apps/dashboard"), stdio: "ignore", windowsHide: true },
);
let chrome, control;
try {
  await ready(async () => (await fetch(base + "/dashboard/")).ok);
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
  const debugPort = await ready(async () =>
    Number(
      (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split(
        "\n",
      )[0],
    ),
  );
  control = await connectBrowser(debugPort);
  for (const name of journeys) {
    const source = (
      await readFile(resolve("apps/dashboard/test", name), "utf8")
    )
      .replaceAll("http://127.0.0.1:5173", base)
      .replaceAll("connectBrowser()", `connectBrowser(${debugPort})`)
      .replaceAll("connectBrowser(9227,", `connectBrowser(${debugPort},`)
      .replaceAll(
        '"./browser-helpers.mjs"',
        JSON.stringify(
          pathToFileURL(resolve("apps/dashboard/test/browser-helpers.mjs"))
            .href,
        ),
      );
    console.log("RUN", name, "in isolated profile");
    await new Promise((done, fail) => {
      const child = spawn(process.execPath, ["--input-type=module"], {
        stdio: ["pipe", "inherit", "inherit"],
        windowsHide: true,
      });
      child.once("error", fail);
      child.once("exit", (code) =>
        code === 0 ? done() : fail(new Error(name + " exited " + code)),
      );
      child.stdin.end(source);
    });
  }
  console.log("PASS: requested existing browser journeys in isolated profile");
} finally {
  if (control) {
    await control.call("Browser.close").catch(() => {});
    control.close();
  }
  chrome?.kill();
  vite.kill();
  // Keep the temporary profile; never delete or attach to existing browser data.
}
