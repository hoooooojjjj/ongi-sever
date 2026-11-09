import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { resolve } from "node:path";
import { root } from "./project.mjs";
const [major, minor] = process.versions.node.split(".").map(Number);
let failed = false;
if (major < 22 || (major === 22 && minor < 12)) {
  console.error("Node 22.12 이상이 필요합니다. nvm use를 실행하세요.");
  failed = true;
} else console.log(`Node ${process.versions.node}: 확인`);
if (!existsSync(resolve(root, "node_modules/tsx"))) {
  console.error("의존성이 없습니다. npm ci를 실행하세요.");
  failed = true;
} else console.log("의존성 설치: 확인");
for (const port of [5173, 3100])
  await new Promise((done) => {
    const server = createServer();
    server.once("error", () => {
      console.log(
        `${port}: 사용 중 — 기존 개발 서버가 열려 있는지 확인하세요.`,
      );
      done();
    });
    server.listen(port, "127.0.0.1", () =>
      server.close(() => {
        console.log(`${port}: 사용 가능`);
        done();
      }),
    );
  });
console.log(
  existsSync(resolve(root, ".env"))
    ? "루트 .env: 존재 (내용은 출력하지 않음)"
    : "루트 .env: 없음 — 대시보드 기본 개발에는 필요하지 않음",
);
process.exitCode = failed ? 1 : 0;
