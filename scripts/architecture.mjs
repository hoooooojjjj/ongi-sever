import { readFileSync } from "node:fs";
import { resolve, posix } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { builtinModules } from "node:module";
import { root, walk } from "./project.mjs";
const api = "apps/api/src/";
const dashboard = `${api}modules/dashboard/`;
const ai = `${api}modules/ai/`;
const frontend = "apps/dashboard/";
const contracts = "packages/contracts/";
const compilerConfigs = new Map();
function compilerOptions(file) {
  const workspace = file.startsWith("apps/dashboard/")
    ? "apps/dashboard"
    : file.startsWith("apps/api/")
      ? "apps/api"
      : "packages/contracts";
  if (!compilerConfigs.has(workspace)) {
    const location = resolve(root, workspace, "tsconfig.json");
    const config = ts.readConfigFile(location, ts.sys.readFile);
    compilerConfigs.set(
      workspace,
      ts.parseJsonConfigFileContent(
        config.config,
        ts.sys,
        resolve(root, workspace),
      ).options,
    );
  }
  return compilerConfigs.get(workspace);
}
export function importProblem(file, name) {
  let target;
  if (name.startsWith("."))
    target = posix.normalize(posix.join(posix.dirname(file), name));
  else if (name.startsWith("@ongi/")) {
    if (name !== "@ongi/contracts")
      return "다른 workspace 구현은 참조할 수 없습니다. @ongi/contracts를 사용하세요.";
    target = contracts;
  }
  const resolution = ts.resolveModuleName(
    name,
    resolve(root, file),
    compilerOptions(file),
    ts.sys,
  ).resolvedModule;
  if (resolution && !resolution.resolvedFileName.includes("/node_modules/")) {
    const relative = posix.relative(
      root.replaceAll("\\", "/"),
      resolution.resolvedFileName.replaceAll("\\", "/"),
    );
    if (!relative.startsWith("..")) target = relative;
  }
  const isTarget = (prefix) =>
    target === prefix.slice(0, -1) || target?.startsWith(prefix);
  if (
    file.startsWith(frontend) &&
    target &&
    !isTarget(frontend) &&
    !isTarget(contracts)
  )
    return "화면에서 서버 내부를 참조할 수 없습니다. 대시보드 API와 @ongi/contracts를 사용하세요.";
  if (
    file.startsWith(frontend + "src/") &&
    (/^(node:|@nestjs|@supabase|dotenv|sharp|multer)/.test(name) ||
      builtinModules.includes(name))
  )
    return "브라우저에 서버 전용 모듈을 넣을 수 없습니다.";
  if (
    file.startsWith(contracts) &&
    (!name.startsWith(".") || !isTarget(contracts))
  )
    return "공유 계약은 서버·다른 패키지의 구현에 의존할 수 없습니다.";
  if (
    file.startsWith(dashboard) &&
    isTarget(ai) &&
    ![`${ai}index`, `${ai}index.ts`].includes(target)
  )
    return "대시보드 서버는 AI 공개 진입점 modules/ai/index만 참조하세요.";
  if (file.startsWith(ai) && isTarget(dashboard))
    return "AI 모듈에서 대시보드 업무 모듈을 참조할 수 없습니다.";
}
export function inspectSource(file, source) {
  const errors = [];
  const ast = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const add = (node, message) =>
    errors.push(
      `${file}:${ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1}: ${message}`,
    );
  const spec = (node, value) => {
    const problem = importProblem(file, value);
    if (problem) add(node, problem);
  };
  const visit = (node) => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    )
      spec(node, node.moduleSpecifier.text);
    if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteral(node.argument.literal)
    )
      spec(node, node.argument.literal.text);
    if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference) &&
      node.moduleReference.expression &&
      ts.isStringLiteral(node.moduleReference.expression)
    )
      spec(node, node.moduleReference.expression.text);
    if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) &&
          node.expression.text === "require"))
    ) {
      if (
        node.arguments.length !== 1 ||
        !ts.isStringLiteralLike(node.arguments[0])
      )
        add(
          node,
          "계산된 import/require는 영역 검사를 우회하므로 사용할 수 없습니다.",
        );
      else spec(node, node.arguments[0].text);
    }
    if (
      file.startsWith(frontend) &&
      ts.isPropertyAccessExpression(node) &&
      /^(?:process|import\.meta)\.env$/.test(node.expression.getText(ast)) &&
      /(?:KEY|SECRET|TOKEN|SUPABASE|CLOVA|GEMINI)/.test(node.name.text)
    )
      add(node, "프론트엔드에서 서버 키를 읽지 마세요.");
    ts.forEachChild(node, visit);
  };
  visit(ast);
  return errors;
}
export function architectureErrors() {
  const files = ["apps", "packages"]
    .flatMap((p) => walk(resolve(root, p)))
    .filter((p) => /\.(?:[cm]?[jt]sx?)$/.test(p) && !p.includes("/test/"));
  const errors = files.flatMap((p) =>
    inspectSource(p, readFileSync(resolve(root, p), "utf8")),
  );
  for (const file of [
    "apps/dashboard/package.json",
    "packages/contracts/package.json",
  ]) {
    const pkg = JSON.parse(readFileSync(resolve(root, file), "utf8"));
    for (const name of Object.keys({
      ...pkg.dependencies,
      ...pkg.devDependencies,
    })) {
      if (name.startsWith("@ongi/") && name !== "@ongi/contracts")
        errors.push(`${file}: 구현 workspace에 의존하지 마세요.`);
      if (/^(?:@nestjs|@supabase|dotenv|sharp|multer)/.test(name))
        errors.push(`${file}: 서버 전용 패키지는 API에만 설치하세요.`);
    }
  }
  return errors;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const errors = architectureErrors();
  if (errors.length) {
    console.error(errors.join("\n"));
    process.exitCode = 1;
  } else console.log("모듈 경계 검사 통과");
}
