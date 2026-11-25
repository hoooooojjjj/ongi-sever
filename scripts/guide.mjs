import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  readdirSync,
} from "node:fs";
import { resolve, dirname, posix } from "node:path";
import { marked, Renderer } from "marked";
import { root, features } from "./project.mjs";
const target = resolve(root, "apps/dashboard/.guide");
rmSync(target, { recursive: true, force: true });
const files = [
  ...readdirSync(resolve(root, "docs")).filter((name) => name.endsWith(".md")),
  "generated/FEATURES.md",
  "generated/WORKSPACE.md",
  "generated/API_ROUTES.md",
  ...features().map((f) => `features/${f.id}.md`),
];
const included = new Set(files);
const escape = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const renderer = new Renderer();
renderer.html = (token) => escape(token.text);
for (const file of files) {
  let body = readFileSync(resolve(root, "docs", file), "utf8").replace(
    /^<!-- feature: [^\r\n]+ -->\r?\n/,
    "",
  );
  let html = await marked.parse(body, { renderer });
  html = html.replace(
    /<a href="([^"]+)"([^>]*)>([\s\S]*?)<\/a>/g,
    (original, href, attrs, label) => {
      if (/^(?:https?:|mailto:|#)/.test(href)) return original;
      const [path, fragment] = href.split("#");
      const destination = posix.normalize(
        posix.join(posix.dirname(file), path),
      );
      if (path.endsWith(".md") && included.has(destination))
        return `<a href="${path.slice(0, -3)}.html${fragment ? "#" + fragment : ""}"${attrs}>${label}</a>`;
      return `<span>${label} (저장소에서 확인)</span>`;
    },
  );
  const dest = resolve(target, file.replace(/\.md$/, ".html"));
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(
    dest,
    `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>온기 개발 안내</title><style>body{max-width:960px;margin:40px auto;padding:0 24px;font:16px/1.8 system-ui;color:#262b22}a{color:#38552f}pre{padding:20px;background:#f3f4ef;overflow:auto}code{font-size:.9em}table{border-collapse:collapse;width:100%}th,td{padding:10px;border:1px solid #ddd}img{max-width:100%}</style><a href="/dashboard/">← 개발 시작 화면</a>${html}</html>`,
  );
}
console.log("로컬 개발 안내 생성 완료 (운영 빌드에는 포함되지 않음)");
