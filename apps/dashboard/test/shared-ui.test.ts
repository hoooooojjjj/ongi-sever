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
const { EvidenceText, evidenceRanges, evidencePositions } = (await tsImport(
  "../src/shared/ui/EvidenceText.tsx",
  options,
)) as typeof import("../src/shared/ui/EvidenceText");

test("evidence highlighting marks exact phrases, preserves surrounding text and safely handles overlap and line breaks", () => {
  const text = "안녕하세요. 그래도 학교는 꼭 가야 해요. 편지해 주세요.";
  const quote = "그래도 학교는 꼭 가야 해요.";
  const markup = renderToStaticMarkup(
    h(EvidenceText, { text, evidence: [quote, "학교는 꼭", "없는 근거"] }),
  );
  assert.ok(
    markup.includes(`<mark class="evidence-highlight">${quote}</mark>`),
  );
  assert.ok(markup.includes("안녕하세요. "));
  assert.equal((markup.match(/<mark/g) ?? []).length, 1);
  assert.deepEqual(evidenceRanges("😀 문장\n둘째 줄 끝", ["문장\n둘째 줄"]), [
    { start: 3, end: 10 },
  ]);
  const multiline = renderToStaticMarkup(
    h(EvidenceText, { text: "앞 문장\n다음 문장", evidence: ["문장\n다음"] }),
  );
  assert.equal((multiline.match(/<mark/g) ?? []).length, 2);
  const escaped = renderToStaticMarkup(
    h(EvidenceText, { text: "<script>안전</script>", evidence: ["<script>"] }),
  );
  assert.ok(!escaped.includes("<script>"));
  const unreadable = renderToStaticMarkup(
    h(EvidenceText, {
      text: "안녕하세요. [판독불가] 많이 속상했을 것 같아요.",
      evidence: [],
    }),
  );
  assert.ok(
    unreadable.includes(
      '<span class="evidence-unreadable" title="OCR이 글씨를 판독하지 못한 구간">[판독불가]</span>',
    ),
  );
});
test("stored page and Unicode offsets highlight only the selected occurrence", () => {
  const page = "😀 같은 문장. 같은 문장.";
  const text = page + "\n\n" + page;
  const start = Array.from(page.slice(0, page.lastIndexOf("같은"))).length;
  const positions = evidencePositions(
    text,
    [
      { id: "first", text: page },
      { id: "second", text: page },
    ],
    [
      { pageId: "second", start, end: start + 6, quote: "같은 문장." },
      { pageId: "first", start: 0, end: 2, quote: "존재하지 않음" },
    ],
  );
  assert.equal(positions.length, 1);
  const markup = renderToStaticMarkup(
    h(EvidenceText, { text, evidence: ["같은 문장."], positions }),
  );
  assert.equal((markup.match(/<mark/g) ?? []).length, 1);
  assert.ok(markup.indexOf("<mark") > markup.indexOf("</p>"));
});

test("exact evidence remains visible when stored OCR offsets cannot be mapped", () => {
  const text = "첫 문장.\n실제 근거 문장.\n마지막 문장.";
  const markup = renderToStaticMarkup(
    h(EvidenceText, {
      text,
      evidence: ["실제 근거 문장."],
      positions: [],
      numberedEvidence: true,
      evidenceNotes: { "실제 근거 문장.": { title: "저장된 AI 이유" } },
    }),
  );
  assert.ok(markup.includes('<mark class="evidence-highlight"'));
  assert.ok(markup.includes('class="paper-evidence-number">근거 1</span>'));
  assert.ok(markup.includes("저장된 AI 이유"));
  assert.ok(
    markup.indexOf('class="paper-evidence-number"') <
      markup.indexOf('class="document-analysis-note"'),
  );
});

test("detail evidence numbers appear only for exact source quotes", () => {
  const text = "첫 문장.\n실제 근거 문장.\n마지막 문장.";
  const markup = renderToStaticMarkup(
    h(EvidenceText, {
      text,
      evidence: ["실제 근거 문장.", "없는 근거"],
      numberedEvidence: true,
      analysisNotes: ["저장된 위험 신호", "없는 근거의 신호"],
    }),
  );
  assert.equal((markup.match(/data-evidence-number=/g) ?? []).length, 1);
  assert.ok(markup.includes('data-evidence-number="근거 1"'));
  assert.ok(markup.includes('class="document-evidence-badge">근거 1</strong>'));
  assert.ok(
    markup.includes(
      'class="document-evidence-title">저장된 위험 신호</strong>',
    ),
  );
  assert.ok(
    markup.indexOf("저장된 위험 신호") > markup.indexOf("실제 근거 문장."),
  );
  assert.ok(
    markup.indexOf("저장된 위험 신호") < markup.indexOf("마지막 문장."),
  );
  assert.ok(!markup.includes("없는 근거의 신호"));
  const withoutEvidence = renderToStaticMarkup(
    h(EvidenceText, {
      text,
      evidence: [],
      numberedEvidence: true,
      analysisNotes: ["저장된 위험 신호"],
    }),
  );
  assert.ok(!withoutEvidence.includes("data-evidence-number"));
  assert.ok(!withoutEvidence.includes("<mark"));
  assert.ok(!withoutEvidence.includes("document-analysis-note"));
});

test("reply explanation appears only beside a linked, highlighted quote", () => {
  const markup = renderToStaticMarkup(
    h(EvidenceText, {
      text: "첫 문장.\n실제 답장 근거.\n마지막 문장.",
      evidence: ["실제 답장 근거."],
      numberedEvidence: true,
      evidenceNotes: {
        "실제 답장 근거.": {
          title: "W3 비난·훈계·강요 방지 · 미충족",
          text: "저장된 가이드라인 설명",
        },
        "없는 문장": "표시하면 안 되는 설명",
      },
    }),
  );
  assert.ok(markup.includes("저장된 가이드라인 설명"));
  assert.ok(markup.includes("W3 비난·훈계·강요 방지 · 미충족"));
  assert.ok(markup.includes('class="document-evidence-badge">근거 1</strong>'));
  assert.ok(
    markup.indexOf("저장된 가이드라인 설명") >
      markup.indexOf("실제 답장 근거."),
  );
  assert.ok(
    markup.indexOf("저장된 가이드라인 설명") < markup.indexOf("마지막 문장."),
  );
  assert.ok(!markup.includes("표시하면 안 되는 설명"));
});

test("numbered evidence without a saved reason keeps its box without inventing an AI finding", () => {
  const markup = renderToStaticMarkup(
    h(EvidenceText, {
      text: "첫 문장.\n실제 근거 문장.\n마지막 문장.",
      evidence: ["실제 근거 문장.", "원문에 없는 근거"],
      numberedEvidence: true,
    }),
  );
  assert.equal(
    (markup.match(/class="document-analysis-note"/g) ?? []).length,
    1,
  );
  assert.ok(markup.includes("개별 근거 설명 없음"));
  assert.ok(markup.includes("근거 1</strong>"));
  assert.ok(!markup.includes("근거 2</strong>"));
  assert.ok(!markup.includes("AI가 판단했습니다"));
});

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
    "＋ 사진 추가",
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
