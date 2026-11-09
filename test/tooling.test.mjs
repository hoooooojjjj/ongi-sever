import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { root } from "../scripts/project.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { inspectSource, architectureErrors } from "../scripts/architecture.mjs";
import { coverageErrors } from "../scripts/change-docs.mjs";
import { features, owningFeature } from "../scripts/project.mjs";

test("architecture checker detects private AI imports, reexports and dynamic access while allowing the gateway", () => {
  const file = "apps/api/src/modules/dashboard/example.ts";
  for (const source of [
    'import { OcrService } from "../ai/ocr/ocr.service";',
    'export * from "../ai/analysis/analysis.service";',
    'const service = require("../ai/jobs/jobs.service");',
    'const service = import("../ai/supabase");',
    'type Source = import("../ai/ocr/ocr.types").OcrResult;',
    "const service = import(prefix + name);",
  ])
    assert.ok(inspectSource(file, source).length, source);
  assert.deepEqual(
    inspectSource(file, 'import { AiGateway } from "../ai/index";'),
    [],
  );
  assert.deepEqual(architectureErrors(), []);
});

test("browser and shared contracts cannot reach server modules or Node secrets", () => {
  for (const [file, source] of [
    [
      "apps/dashboard/src/features/example.ts",
      'import { createApp } from "../../../api/src/app";',
    ],
    ["apps/dashboard/src/features/example.ts", 'import fs from "fs";'],
    [
      "apps/dashboard/src/features/example.ts",
      'import x from "@nestjs/common";',
    ],
    [
      "apps/dashboard/src/features/example.ts",
      "const key = import.meta.env.VITE_GEMINI_API_KEY;",
    ],
    [
      "packages/contracts/src/example.d.ts",
      'import { Config } from "../../../apps/api/src/platform/config";',
    ],
    [
      "apps/api/src/modules/ai/example.ts",
      'import x from "../dashboard/dashboard.module";',
    ],
  ])
    assert.ok(inspectSource(file, source).length, source);
});

test("documentation coverage requires the affected feature, a change note and ownership of new source", () => {
  const all = features();
  const source = "apps/dashboard/src/features/incoming-letters/List.tsx";
  assert.equal(owningFeature(source, all).id, "incoming-letters");
  const missing = coverageErrors([source], all);
  assert.ok(missing.some((e) => e.includes("incoming-letters.md")));
  assert.ok(missing.some((e) => e.includes("docs/changes")));
  assert.deepEqual(
    coverageErrors(
      [source, "docs/features/incoming-letters.md", "docs/changes/example.md"],
      all,
    ),
    [],
  );
  assert.ok(
    coverageErrors(
      ["apps/unknown/src/example.ts", "docs/changes/example.md"],
      all,
    ).some((e) => e.includes("담당 기능 문서")),
  );
});

test("generated local guide links stay within included documentation and remain usable", () => {
  execFileSync(process.execPath, ["scripts/guide.mjs"], { cwd: root });
  const base = resolve(root, "apps/dashboard/.guide");
  const visit = (directory) =>
    readdirSync(directory, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory()
        ? visit(resolve(directory, e.name))
        : [resolve(directory, e.name)],
    );
  for (const file of visit(base)) {
    const html = readFileSync(file, "utf8");
    assert.ok(!html.includes("&lt;!-- feature:"));
    for (const match of html.matchAll(/href="([^"]+)"/g)) {
      const href = match[1];
      if (/^(?:https?:|mailto:|#|\/dashboard\/)/.test(href)) continue;
      assert.ok(
        existsSync(resolve(dirname(file), href.split("#")[0])),
        `${file}: ${href}`,
      );
    }
  }
});
