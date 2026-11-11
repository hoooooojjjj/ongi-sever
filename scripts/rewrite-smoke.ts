import { loadConfig } from "../apps/api/src/platform/config";
import { judgeRewrite } from "../apps/api/src/modules/ai/analysis/rewrite.analyzer";
import { rewriteTranscripts } from "../apps/api/src/modules/ai/analysis/rewrite.controller";
import { rewriteCases } from "../apps/api/src/modules/ai/analysis/rewrite.cases";
async function main() {
  const cases = [rewriteCases[0], rewriteCases[6], rewriteCases[12]];
  if (!process.argv.includes("--execute")) {
    console.log(
      JSON.stringify({
        execute: false,
        maxCalls: 3,
        cases: cases.map((c) => c.id),
        note: "합성 사례·잠정 기대값이며 공식 Ground Truth가 아닙니다.",
      }),
    );
    return;
  }
  const c = loadConfig();
  if (c.REWRITE_MODE !== "temporary") throw new Error();
  for (const sample of cases) {
    try {
      const judged = await judgeRewrite(
        rewriteTranscripts(sample.originalText, sample.replyText),
        c.GEMINI_API_KEY,
        c.ANALYSIS_MODEL || c.GEMINI_MODEL,
        AbortSignal.timeout(c.ANALYSIS_TIMEOUT_MS),
      );
      console.log(
        JSON.stringify({
          id: sample.id,
          expected: sample.provisionalExpected,
          recommendation: judged.result.recommendation,
        }),
      );
    } catch {
      console.error(JSON.stringify({ id: sample.id, status: "failed" }));
      process.exitCode = 1;
      break;
    }
  }
}
main().catch(() => {
  console.error("REWRITE_SMOKE_FAILED: check configuration");
  process.exitCode = 1;
});
