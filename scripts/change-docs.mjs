import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { root, walk, features, owningFeature } from "./project.mjs";
export function coverageErrors(paths, all) {
  const errors = [];
  const changed = new Set(paths);
  const maintenanceScript = (path) =>
    /^scripts\/(?:change-docs|docs|openapi|architecture)\.mjs$/.test(path) ||
    path.startsWith("scripts/deployment/");
  const code = paths.filter(
    (p) =>
      (/^(?:apps|packages)\/.*\/src\//.test(p) ||
        p.startsWith("scripts/") ||
        p.startsWith("supabase/migrations/") ||
        ["package.json", "Dockerfile", ".dockerignore"].includes(p)) &&
      /(?:\.(?:[cm]?[jt]sx?|css|sql|json|mjs)|Dockerfile|\.dockerignore)$/.test(
        p,
      ) &&
      !p.includes("/generated/") &&
      !maintenanceScript(p),
  );
  const required = new Map();
  for (const p of code) {
    const feature = owningFeature(p, all);
    if (!feature)
      errors.push(
        `${p}: 담당 기능 문서가 없습니다. docs/features에 기능 문서를 등록하세요.`,
      );
    else required.set(feature.id, feature);
  }
  for (const feature of required.values())
    if (!changed.has(feature.file))
      errors.push(
        `${feature.file}: 관련 코드가 변경됐습니다. 현재 상태·검증 방법·다음 작업을 갱신하세요.`,
      );
  if (
    code.length &&
    !paths.some(
      (p) => /^docs\/changes\/[^/]+\.md$/.test(p) && !p.endsWith("TEMPLATE.md"),
    )
  )
    errors.push(
      "docs/changes에 이번 작업의 변경 이유·검증·미완료 사항을 기록하세요.",
    );
  return errors;
}
export function changedFiles(base = process.env.CHANGE_BASE) {
  const git = (args) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8" })
      .split("\n")
      .filter(Boolean);
  if (base && !/^[a-f0-9]{40}$/.test(base))
    throw new Error("CHANGE_BASE에는 PR 기준 커밋의 40자리 SHA를 넣으세요.");
  if (base && /^0+$/.test(base))
    base = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
  const args = base
    ? ["diff", "--no-renames", "--name-only", base, "--"]
    : ["diff", "--no-renames", "--name-only", "--"];
  return [
    ...new Set([
      ...git(args),
      ...git(["diff", "--cached", "--no-renames", "--name-only", "--"]),
      ...git(["ls-files", "--others", "--exclude-standard"]),
    ]),
  ];
}
export function fullCoverageErrors(all) {
  const source = [
    "apps/api/src",
    "apps/dashboard/src",
    "packages/contracts/src",
    "scripts",
  ]
    .flatMap((p) => walk(resolve(root, p)))
    .filter(
      (p) => /\.(?:ts|tsx|mjs|css)$/.test(p) && !p.includes("/generated/"),
    );
  return source
    .filter((p) => !owningFeature(p, all))
    .map((p) => `${p}: 기능 문서의 paths에 등록하세요.`);
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  try {
    const strict = process.argv.includes("--strict");
    const all = features();
    const errors = [
      ...fullCoverageErrors(all),
      ...coverageErrors(changedFiles(), all),
    ];
    if (errors.length) {
      const message = `문서 연결 권장 사항:\n${errors.join("\n")}`;
      if (strict) {
        console.error(message);
        process.exitCode = 1;
      } else {
        console.warn(message);
        console.warn(
          "MVP에서는 경고만 표시합니다. 문서를 반드시 확인하려면 npm run docs:coverage:strict을 실행하세요.",
        );
      }
    } else console.log("기능 문서·변경 기록 연결 확인 완료");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
