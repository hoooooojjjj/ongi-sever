import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { tsImport } from "tsx/esm/api";
import type { ProcessingDisplayState } from "../src/shared/ui/ProcessingStatus";

// Use the existing dashboard JSX configuration without changing root scripts.
const options = {
  parentURL: import.meta.url,
  tsconfig: resolve("apps/dashboard/tsconfig.json"),
};
const { PageEditor } = (await tsImport(
  "../src/shared/ui/PageEditor.tsx",
  options,
)) as typeof import("../src/shared/ui/PageEditor");
const { ProcessingPanel, ProcessingSummary } = (await tsImport(
  "../src/shared/ui/ProcessingStatus.tsx",
  options,
)) as typeof import("../src/shared/ui/ProcessingStatus");

test("image editor renders supplied pages and content without a provider or sample source", () => {
  let changes = 0;
  const markup = renderToStaticMarkup(
    h(PageEditor, {
      pages: [
        {
          id: "injected-page",
          name: "Synthetic page",
          src: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E",
        },
      ],
      onChange: () => {
        changes++;
      },
      pageLabel: "문서",
      header: h("p", null, "제공된 안내"),
      footer: h("p", null, "제공된 페이지 설명"),
      renderActions: () =>
        h("button", { type: "button" }, "호출자가 제공한 작업"),
    }),
  );
  for (const text of [
    "문서 1장 미리보기",
    "교체",
    "삭제",
    "이미지 파일 선택",
    "제공된 안내",
    "제공된 페이지 설명",
    "호출자가 제공한 작업",
  ])
    assert.ok(markup.includes(text), text);
  assert.ok(
    !markup.includes("시연용 샘플") && !markup.includes("모의 이미지 품질"),
  );
  assert.equal(changes, 0);
});

test("processing view renders injected progress and errors without a service", () => {
  const cases: [
    ProcessingDisplayState["ocrStatus"],
    ProcessingDisplayState["aiStatus"],
    number,
  ][] = [
    ["pending", "pending", 0],
    ["processing", "pending", 1],
    ["completed", "pending", 2],
    ["completed", "processing", 3],
    ["completed", "completed", 4],
    ["unreadable", "skipped", 0],
    ["failed", "skipped", 0],
    ["completed", "failed", 2],
  ];
  for (const [ocrStatus, aiStatus, value] of cases) {
    const markup = renderToStaticMarkup(
      h(ProcessingPanel, {
        job: {
          id: "injected-job",
          ocrStatus,
          aiStatus,
          error: "외부에서 전달한 상태 안내",
        },
      }),
    );
    assert.ok(markup.includes(`data-ocr-status="${ocrStatus}"`));
    assert.ok(markup.includes(`data-ai-status="${aiStatus}"`));
    assert.ok(markup.includes(`value="${value}"`));
    assert.ok(markup.includes("외부에서 전달한 상태 안내"));
    assert.ok(!markup.includes("<button"), "retry is controlled by the caller");
  }
});

test("retry display accepts caller-owned callback, busy and feedback without executing the callback", () => {
  let retries = 0;
  const markup = renderToStaticMarkup(
    h(ProcessingPanel, {
      job: { id: "retry-job", ocrStatus: "completed", aiStatus: "failed" },
      onRetry: () => {
        retries++;
      },
      feedback: {
        busy: true,
        error: "전달된 재시도 오류",
        message: "전달된 처리 안내",
      },
      retryNotice: "전달된 재시도 설명",
    }),
  );
  assert.ok(markup.includes("AI 재시도 · OCR 유지"));
  assert.ok(markup.includes('disabled=""'));
  for (const text of [
    "전달된 재시도 오류",
    "전달된 처리 안내",
    "전달된 재시도 설명",
  ])
    assert.ok(markup.includes(text));
  assert.equal(retries, 0);
});

test("processing summary displays supplied counts without reading workflow items", () => {
  const markup = renderToStaticMarkup(
    h(ProcessingSummary, {
      total: 19,
      counts: { waiting: 3, active: 4, completed: 5, attention: 7 },
    }),
  );
  for (const text of [
    "접수 19",
    "분석 대기 3",
    "처리 중 4",
    "AI 완료 5",
    "직접 확인 7",
  ])
    assert.ok(markup.includes(text));
});

test("shared UI has no runtime feature dependency, and editor/status have no feature imports or business calls", () => {
  const root = resolve("apps/dashboard/src/shared/ui");
  const errors: string[] = [];
  for (const name of readdirSync(root).filter((n) => n.endsWith(".tsx"))) {
    const pureTarget = ["PageEditor.tsx", "ProcessingStatus.tsx"].includes(
      name,
    );
    const source = readFileSync(resolve(root, name), "utf8");
    const ast = ts.createSourceFile(
      name,
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    function visit(node: ts.Node) {
      if (
        (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
        node.moduleSpecifier &&
        ts.isStringLiteral(node.moduleSpecifier) &&
        node.moduleSpecifier.text.includes("features/")
      ) {
        let typeOnly = ts.isImportDeclaration(node)
          ? node.importClause?.isTypeOnly
          : node.isTypeOnly;
        if (
          ts.isImportDeclaration(node) &&
          node.importClause &&
          !node.importClause.name &&
          node.importClause.namedBindings &&
          ts.isNamedImports(node.importClause.namedBindings)
        )
          typeOnly ||= node.importClause.namedBindings.elements.every(
            (e) => e.isTypeOnly,
          );
        if (pureTarget || !typeOnly)
          errors.push(name + ": feature import " + node.moduleSpecifier.text);
      }
      if (pureTarget && ts.isCallExpression(node)) {
        const called = ts.isIdentifier(node.expression)
          ? node.expression.text
          : ts.isPropertyAccessExpression(node.expression)
            ? node.expression.name.text
            : "";
        if (
          [
            "usePrototype",
            "useTask",
            "execute",
            "retry",
            "getStatus",
            "subscribeStatus",
            "samplePage",
          ].includes(called)
        )
          errors.push(name + ": business call " + called);
      }
      ts.forEachChild(node, visit);
    }
    visit(ast);
  }
  assert.deepEqual(errors, []);
});
