import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { format } from "prettier";
import openapiTS, { astToString } from "openapi-typescript";
import { root, walk, features } from "./project.mjs";
const check = process.argv.includes("--check");
if (!check && !process.argv.includes("--write"))
  throw new Error("Use --write or --check");
const all = features();
if (new Set(all.map((f) => f.id)).size !== all.length)
  throw new Error("기능 ID가 중복됩니다.");
const spec = JSON.parse(
  readFileSync(resolve(root, "docs/openapi.json"), "utf8"),
);
const generated =
  "<!-- 자동 생성: 직접 편집하지 말고 npm run docs:sync 실행 -->\n\n";
const featureTable = `${generated}# 기능별 현재 상태\n\n기능 설명이 기준입니다. 검증됨은 기재한 검증 범위에 한하며 실제 AI 정확도·운영 준비를 뜻하지 않습니다.\n\n| 기능 | 담당 | 상태 | 설명 |\n| --- | --- | --- | --- |\n${all.map((f) => `| ${f.title} | ${f.owner} | ${f.status} | [자세히](../features/${f.id}.md) |`).join("\n")}\n`;
const source = [
  "apps/api/src",
  "apps/dashboard/src",
  "packages/contracts/src",
  "scripts",
].flatMap((p) => walk(resolve(root, p)));
const workspace = `${generated}# 코드 위치 안내\n\n- 화면: apps/dashboard — 대시보드 담당\n- 업무 API: apps/api/src/modules/dashboard — 대시보드 담당\n- OCR·분석·Worker: apps/api/src/modules/ai — AI 담당\n- 실행·HTTP·공유 계약·DB 변경: 공동 검토\n\n## 소스 파일\n\n${source.map((p) => `- [${p}](../../${p})`).join("\n")}\n`;
const methods = ["get", "post", "put", "patch", "delete", "head", "options"];
const rows = Object.entries(spec.paths)
  .sort(([a], [b]) => a.localeCompare(b, "en"))
  .flatMap(([path, item]) =>
    methods
      .filter((method) => item[method])
      .map((method) => {
        const op = item[method];
        return `| ${method.toUpperCase()} | ${path} | ${op.summary ?? ""} | ${op.security?.length ? "서버 API 키" : "공개 상태 확인"} |`;
      }),
  );
const routes = `${generated}# API 경로\n\n실제 계약은 [OpenAPI](../openapi.json)가 기준입니다. 직원 인증용 API는 아직 없습니다.\n\n| 메서드 | 경로 | 용도 | 인증 |\n| --- | --- | --- | --- |\n${rows.join("\n")}\n`;
const types = astToString(await openapiTS(spec, { alphabetize: true }));
const outputs = new Map([
  ["docs/generated/FEATURES.md", featureTable],
  ["docs/generated/WORKSPACE.md", workspace],
  ["docs/generated/API_ROUTES.md", routes],
  ["packages/contracts/src/generated/api.d.ts", types],
]);
let failed = false;
for (const [path, content] of outputs) {
  const formatted = await format(content, {
    parser: path.endsWith(".md") ? "markdown" : "typescript",
  });
  if (check) {
    let actual = "";
    try {
      actual = readFileSync(resolve(root, path), "utf8");
    } catch {
      /* missing */
    }
    if (actual !== formatted) {
      console.error(
        `${path}: 갱신이 필요합니다. npm run docs:sync 후 커밋하세요.`,
      );
      failed = true;
    }
  } else {
    mkdirSync(dirname(resolve(root, path)), { recursive: true });
    writeFileSync(resolve(root, path), formatted);
  }
}
if (failed) process.exitCode = 1;
else
  console.log(
    check ? "문서·API 타입 최신 상태 확인 완료" : "문서·API 타입 갱신 완료",
  );
