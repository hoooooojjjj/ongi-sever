import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createServer } from "node:net";
const cwd = fileURLToPath(new URL("../", import.meta.url));
const mvpWorker = process.argv[2] === "mvp-worker";
const mvp = process.argv[2] === "mvp" || mvpWorker;
const mode = mvp ? "full" : process.argv[2];
if (!["dashboard", "full"].includes(mode))
  throw new Error("Use dashboard, full, mvp, or mvp-worker");
const localWorkerEnabled = mvpWorker
  ? "true"
  : mvp
    ? (process.env.WORKER_ENABLED ?? "false")
    : undefined;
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
const portChecks = [
  { port: 5173, host: "127.0.0.1" },
  { port: mode === "full" ? port : 3100, host: "0.0.0.0" },
];
for (const { port: candidate, host } of portChecks) {
  await new Promise((done, fail) => {
    const server = createServer();
    server.once("error", () =>
      fail(
        new Error(
          `${candidate} 포트가 사용 중입니다. 기존 개발 터미널을 확인하거나 lsof -ti :${candidate} | xargs kill 로 정리하세요.`,
        ),
      ),
    );
    server.listen(candidate, host, () => server.close(done));
  });
}
const children = [];
let stopping = false;
function signalChild(child, signal) {
  if (!child.pid) return;
  if (process.platform !== "win32") {
    try {
      process.kill(-child.pid, signal);
      return;
    } catch {
      /* fall through to direct child signal */
    }
  }
  try {
    child.kill(signal);
  } catch {
    /* already closed */
  }
}
function isGroupAlive(child) {
  if (!child.pid) return false;
  if (process.platform !== "win32") {
    try {
      process.kill(-child.pid, 0);
      return true;
    } catch (error) {
      return error?.code === "EPERM";
    }
  }
  return child.exitCode === null && child.signalCode === null;
}
function forceKillAll(code) {
  for (const child of children) signalChild(child, "SIGKILL");
  process.exit(code);
}
function stop(code = 0) {
  if (stopping) {
    forceKillAll(code);
    return;
  }
  stopping = true;
  process.exitCode = code;
  for (const child of children) signalChild(child, "SIGTERM");
  const deadline = Date.now() + 2500;
  const poll = setInterval(() => {
    if (!children.some(isGroupAlive)) {
      clearInterval(poll);
      process.exit(code);
      return;
    }
    if (Date.now() >= deadline) {
      clearInterval(poll);
      forceKillAll(code);
    }
  }, 100);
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
      ...(mvp
        ? {
            MVP_ENABLED: "true",
            VITE_DASHBOARD_MODE: "api",
            WORKER_ENABLED: localWorkerEnabled,
          }
        : {}),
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
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
process.on("SIGHUP", () => stop(0));
console.log(`\n대시보드: http://localhost:5173/dashboard/ · API: ${target}`);
if (mode === "dashboard")
  console.log(
    "개발 연결 확인 모드: 외부 DB·OCR·AI Worker를 실행하지 않습니다.",
  );
else if (mvp && localWorkerEnabled === "false")
  console.log(
    "공유 MVP 모드(로컬 Worker 비활성화): DB 읽기·쓰기·업로드는 정상 동작하며, 배포 서버 Worker와의 충돌을 막기 위해 로컬 자동 처리는 꺼두었습니다. 로컬 Worker 테스트가 필요하면 npm run dev:mvp:worker를 사용하세요.",
  );
else
  console.log(
    "전체 모드: 루트 .env를 사용하며 Worker가 유료 AI API를 호출할 수 있습니다. PORT 설정에 맞춰 연결합니다.",
  );
