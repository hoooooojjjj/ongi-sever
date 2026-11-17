import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createServer } from "node:net";
const cwd = fileURLToPath(new URL("../", import.meta.url));
const mvp = process.argv[2] === "mvp";
const mode = mvp ? "full" : process.argv[2];
if (!["dashboard", "full"].includes(mode))
  throw new Error("Use dashboard or full");
const guide = spawnSync(process.execPath, ["scripts/guide.mjs"], {
  cwd,
  stdio: "inherit",
});
if (guide.status !== 0) process.exit(guide.status ?? 1);
let port = 3000;
if (mode === "full") {
  const { config } = await import("dotenv");
  const configured = config({
    path: new URL("../.env", import.meta.url),
    processEnv: {},
    quiet: true,
  });
  port = Number(process.env.PORT ?? configured.parsed?.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("PORT 설정을 확인하세요.");
}
const target =
  mode === "full" ? `http://127.0.0.1:${port}` : "http://127.0.0.1:3100";
for (const candidate of [5173, mode === "full" ? port : 3100]) {
  await new Promise((done, fail) => {
    const server = createServer();
    server.once("error", () =>
      fail(
        new Error(
          `${candidate} 포트가 사용 중입니다. 기존 개발 터미널을 확인하거나 npm run doctor를 실행하세요.`,
        ),
      ),
    );
    server.listen(candidate, "127.0.0.1", () => server.close(done));
  });
}
const children = [];
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      child.kill("SIGTERM");
    }
  }
  const timer = setTimeout(() => {
    for (const child of children) {
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        /* already closed */
      }
    }
  }, 4000);
  timer.unref();
}
const commands = [
  [
    process.execPath,
    [
      "--import",
      "tsx",
      "--watch",
      mode === "full"
        ? "apps/api/src/main.ts"
        : "apps/api/src/dashboard-main.ts",
    ],
  ],
  ["npm", ["run", "dev", "--workspace", "@ongi/dashboard"]],
];
for (const [command, args] of commands) {
  const child = spawn(command, args, {
    cwd,
    stdio: "inherit",
    detached: true,
    env: {
      ...process.env,
      ...(mvp ? { MVP_ENABLED: "true", VITE_DASHBOARD_MODE: "api" } : {}),
      DASHBOARD_API_TARGET: target,
    },
  });
  children.push(child);
  child.once("error", () => {
    console.error(
      "개발 프로세스를 실행하지 못했습니다. npm ci와 npm run doctor를 확인하세요.",
    );
    stop(1);
  });
  child.once("exit", (code) => {
    if (!stopping) stop(code || 1);
  });
}
process.once("SIGINT", () => stop());
process.once("SIGTERM", () => stop());
console.log(`\n대시보드: http://localhost:5173/dashboard/ · API: ${target}`);
if (mode === "dashboard")
  console.log(
    "개발 연결 확인 모드: 외부 DB·OCR·AI Worker를 실행하지 않습니다.",
  );
else
  console.log(
    "전체 모드: 루트 .env를 사용하며 Worker가 유료 AI API를 호출할 수 있습니다. PORT 설정에 맞춰 연결합니다.",
  );
