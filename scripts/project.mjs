import { readdirSync, readFileSync } from "node:fs";
import { resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
export const root = fileURLToPath(new URL("../", import.meta.url));
export function walk(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
    .flatMap((entry) => {
      if (
        ["node_modules", "dist", ".git", ".guide", "public"].includes(
          entry.name,
        )
      )
        return [];
      const path = resolve(directory, entry.name);
      return entry.isDirectory()
        ? walk(path)
        : [relative(root, path).replaceAll("\\", "/")];
    });
}
export function features() {
  return readdirSync(resolve(root, "docs/features"))
    .filter((p) => p.endsWith(".md") && p !== "TEMPLATE.md")
    .sort()
    .map((name) => {
      const file = `docs/features/${name}`;
      const body = readFileSync(resolve(root, file), "utf8");
      const raw = body.match(/^<!-- feature: ([^\n]+) -->/);
      if (!raw)
        throw new Error(`${file}: 첫 줄의 feature 메타데이터가 필요합니다.`);
      const meta = JSON.parse(raw[1]);
      if (
        !/^[a-z0-9-]+$/.test(meta.id) ||
        !meta.title ||
        !meta.owner ||
        !["예정", "개발 중", "구현됨", "검증됨"].includes(meta.status) ||
        !Array.isArray(meta.paths) ||
        !meta.paths.length ||
        !meta.paths.every(
          (p) =>
            typeof p === "string" &&
            p.length > 0 &&
            !p.startsWith("/") &&
            !p.includes(".."),
        )
      )
        throw new Error(`${file}: feature 메타데이터 형식을 확인하세요.`);
      for (const heading of [
        "목적",
        "현재 가능한 것",
        "아직 안 되는 것",
        "관련 코드·API",
        "검증 방법",
        "다음 작업",
      ]) {
        if (!body.includes(`## ${heading}`))
          throw new Error(`${file}: '${heading}' 항목이 필요합니다.`);
      }
      return { ...meta, file, body };
    });
}
export function belongs(path, prefix) {
  return prefix.endsWith("/") ? path.startsWith(prefix) : path === prefix;
}
export function owningFeature(path, all) {
  return all
    .flatMap((f) =>
      f.paths
        .filter((p) => belongs(path, p))
        .map((p) => ({ feature: f, length: p.length })),
    )
    .sort((a, b) => b.length - a.length)[0]?.feature;
}
