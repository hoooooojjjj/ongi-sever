import { loadConfig } from "../apps/api/src/platform/config";
import { judgeRisk } from "../apps/api/src/modules/ai/analysis/risk.analyzer";
import { riskCases } from "../apps/api/src/modules/ai/analysis/risk.cases";
import { randomUUID } from "node:crypto";
async function main() {
  const cases = [riskCases[0], riskCases[6], riskCases[14]];
  if (!process.argv.includes("--execute")) {
    console.log(
      JSON.stringify({
        execute: false,
        maxCalls: 3,
        cases: cases.map((c) => c.id),
        note: "합성 사례의 잠정 기대값이며 공식 Ground Truth가 아닙니다.",
      }),
    );
    return;
  }
  const c = loadConfig();
  if (c.RISK_MODE !== "temporary")
    throw new Error("Enable RISK_MODE=temporary");
  for (const sample of cases) {
    try {
      const judged = await judgeRisk(
        [
          {
            ref: {
              role: "incoming",
              ocrJobId: randomUUID(),
              resultVersion: 1,
              contentHash: "synthetic",
            },
            pages: [
              {
                pageId: randomUUID(),
                position: 0,
                text: sample.text,
                quality: "synthetic",
                warnings: [],
                uncertain: [],
              },
            ],
          },
        ],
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
  console.error("RISK_SMOKE_FAILED: check configuration");
  process.exitCode = 1;
});
