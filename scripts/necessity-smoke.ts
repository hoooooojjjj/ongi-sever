import { loadConfig } from "../apps/api/src/platform/config";
import { judgeNecessity } from "../apps/api/src/modules/ai/analysis/necessity.analyzer";
import { necessityCases } from "../apps/api/src/modules/ai/analysis/necessity.cases";
import { randomUUID } from "node:crypto";
async function main() {
  const cases = [necessityCases[0], necessityCases[6], necessityCases[12]];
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
  if (c.REPLY_NECESSITY_MODE !== "temporary")
    throw new Error("Enable REPLY_NECESSITY_MODE=temporary");
  for (const sample of cases) {
    try {
      const judged = await judgeNecessity(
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
  console.error("NECESSITY_SMOKE_FAILED: check configuration");
  process.exitCode = 1;
});
