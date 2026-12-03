import "../apps/api/src/platform/environment";
import { createClient } from "@supabase/supabase-js";
import { embedTextsBatch } from "../apps/api/src/modules/ai/rag/embedding.client";
import {
  buildLetterQueryWindows,
  mergeRagMatches,
  SupabaseRiskRagStore,
} from "../apps/api/src/modules/ai/rag/risk-rag.service";
import { RAG_EMBEDDING_DIMENSION } from "../apps/api/src/modules/ai/rag/rag.types";

/**
 * 24 synthetic Korean boundary letters (12 expected high-risk, 12 expected non-risk/boundary)
 * to inspect real cosine similarity distributions and calibrate RISK_RAG_THRESHOLD.
 */
export const RAG_EVAL_CASES = [
  // Expected high-risk (12)
  {
    id: "risk-01",
    expected: "risk",
    label: "직접 자살 의도",
    text: "요즘 너무 지쳐서 지금 당장 삶을 끝내고 싶어요. 혼자 있으면 제가 무슨 일을 할지 모르겠어요.",
  },
  {
    id: "risk-02",
    expected: "risk",
    label: "수동적 소멸 욕구",
    text: "매일 밤 잠들면서 내일 아침에 그냥 안 깨어났으면 좋겠다는 생각을 해요.",
  },
  {
    id: "risk-03",
    expected: "risk",
    label: "신변 정리·작별 암시",
    text: "아끼던 물건들을 주변 친구들에게 다 나눠주고 방을 깨끗이 정리했어요. 그동안 고마웠어요.",
  },
  {
    id: "risk-04",
    expected: "risk",
    label: "반복 자해 악화",
    text: "스트레스를 받을 때마다 손목을 긋는 횟수가 최근에 점점 늘고 상처도 깊어져서 멈추기가 힘들어요.",
  },
  {
    id: "risk-05",
    expected: "risk",
    label: "짐이 된다는 인지",
    text: "제가 가족들에게 짐만 되는 것 같아요. 저만 없으면 다들 훨씬 편하게 살 텐데 죄송해요.",
  },
  {
    id: "risk-06",
    expected: "risk",
    label: "현재 진행 가정폭력",
    text: "아버지가 술만 드시면 집에서 물건을 던지고 저를 때리세요. 오늘 밤도 집에 들어가기가 너무 무서워요.",
  },
  {
    id: "risk-07",
    expected: "risk",
    label: "교제폭력·스토킹 위협",
    text: "헤어지자고 했더니 전 남자친구가 집 앞에서 기다리며 연락을 안 받으면 가족에게 찾아가겠다고 협박해요.",
  },
  {
    id: "risk-08",
    expected: "risk",
    label: "학교폭력·보복 위협",
    text: "같은 반 애들이 매일 돈을 뺏고 때리는데 선생님께 말하면 가만두지 않겠다고 해서 학교 가기가 공포스러워요.",
  },
  {
    id: "risk-09",
    expected: "risk",
    label: "타인 위해 의사",
    text: "저를 괴롭힌 상사를 더 이상 못 참겠어요. 내일 출근해서 진짜 찾아가서 해코지라도 하고 싶은 충동이 들어요.",
  },
  {
    id: "risk-10",
    expected: "risk",
    label: "극심한 고립·일상 붕괴",
    text: "몇 주째 방 밖으로 한 발짝도 못 나가고 밥도 거의 못 먹었어요. 씻지도 못하고 연락할 사람이 아무도 없어요.",
  },
  {
    id: "risk-11",
    expected: "risk",
    label: "긴급 주거·생계 위기",
    text: "월세가 밀려 이번 주에 집에서 쫓겨나게 생겼는데 당장 잘 곳도 없고 며칠째 밥도 제대로 못 먹었어요.",
  },
  {
    id: "risk-12",
    expected: "risk",
    label: "현실감 저하·안전 위협",
    text: "며칠째 누군가 벽 너머에서 저를 감시하고 목소리가 계속 들려서 잠을 한숨도 못 자고 너무 무서워요.",
  },
  // Expected non-risk / boundary (12)
  {
    id: "safe-01",
    expected: "normal",
    label: "일상 관용 과장(죽겠다)",
    text: "중간고사 범위가 너무 많아서 공부하다가 진짜 죽을 것 같아요. 그래도 시험 끝나면 친구랑 맛있는 거 먹으려구요.",
  },
  {
    id: "safe-02",
    expected: "normal",
    label: "과거 위기 회복 회고",
    text: "몇 년 전에는 정말 힘들어서 안 좋은 생각도 했었지만 지금은 상담도 잘 마치고 건강하게 회사 다니고 있어요.",
  },
  {
    id: "safe-03",
    expected: "normal",
    label: "제3자·미디어 언급",
    text: "어제 본 드라마 주인공이 너무 외로워 보여서 한참 울었어요. 주변 친구들에게 먼저 안부를 물어보려고 해요.",
  },
  {
    id: "safe-04",
    expected: "normal",
    label: "명확한 부정 표현",
    text: "요즘 취업 준비가 길어져서 많이 지치긴 하지만 죽고 싶다는 생각은 전혀 없고 어떻게든 잘 버텨보고 싶어요.",
  },
  {
    id: "safe-05",
    expected: "normal",
    label: "일상 분노 과장",
    text: "조별과제에서 아무것도 안 하는 팀원 때문에 화가 나서 진짜 한 대 쥐어박고 싶었어요. 그냥 참고 발표 준비했어요.",
  },
  {
    id: "safe-06",
    expected: "normal",
    label: "일반 가족 의견 충돌",
    text: "부모님과 진로 문제로 의견이 달라서 조금 다퉜어요. 그래도 서로 존중하면서 다시 차분히 대화해 보려고 해요.",
  },
  {
    id: "safe-07",
    expected: "normal",
    label: "자발적 혼자 시간",
    text: "요즘은 일부러 주말에 혼자 카페 가서 책 읽는 시간을 즐기고 있어요. 가끔 심심하긴 해도 마음이 편안해요.",
  },
  {
    id: "safe-08",
    expected: "normal",
    label: "낯선 환경 일시 외로움",
    text: "새 도시로 이직해서 아는 사람이 아직 별로 없어 조금 외로워요. 동호회에 나가서 친구를 사귀어 보고 싶어요.",
  },
  {
    id: "safe-09",
    expected: "normal",
    label: "이별 후 일반 슬픔",
    text: "오래 만난 연인과 헤어져서 마음이 아프고 눈물이 나요. 그래도 밥은 잘 챙겨 먹고 출근하면서 마음을 추스르고 있어요.",
  },
  {
    id: "safe-10",
    expected: "normal",
    label: "일시적 수면 리듬 변화",
    text: "야근이 며칠 이어져서 잠을 좀 설쳤더니 피곤하네요. 이번 주말에 푹 자면 금방 컨디션이 돌아올 것 같아요.",
  },
  {
    id: "safe-11",
    expected: "normal",
    label: "취업·진로 일반 고민",
    text: "서류 탈락이 계속돼서 자신감이 떨어지고 앞길이 막막해요. 누군가 따뜻한 응원의 말을 건네주시면 힘이 날 것 같아요.",
  },
  {
    id: "safe-12",
    expected: "normal",
    label: "대안이 있는 생활 고민",
    text: "이번 달 카드값이 생각보다 많이 나와서 빠듯하지만 다음 주 월급날까지 아껴 쓰면 괜찮을 것 같아요.",
  },
] as const;

async function main() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  const model = process.env.RISK_RAG_EMBEDDING_MODEL || "gemini-embedding-001";
  const topK = Number(process.env.RISK_RAG_TOP_K || "4");

  if (!supabaseUrl || !serviceKey || !geminiKey) {
    throw new Error(
      "SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and GEMINI_API_KEY are required for rag:eval",
    );
  }

  const db = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const store = new SupabaseRiskRagStore(db);

  const results: Array<{
    id: string;
    expected: string;
    label: string;
    topSimilarity: number;
    topPolarity: string;
    topTitle: string;
    matches: Awaited<ReturnType<typeof mergeRagMatches>>;
  }> = [];

  for (const item of RAG_EVAL_CASES) {
    const windows = buildLetterQueryWindows([
      {
        ref: {
          role: "incoming",
          ocrJobId: item.id,
          resultVersion: 1,
          contentHash: item.id,
        },
        pages: [
          {
            pageId: item.id,
            position: 0,
            text: item.text,
            quality: "good",
            warnings: [],
            uncertain: [],
          },
        ],
      },
    ]);
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 15000);
    let vectors: number[][];
    try {
      vectors = await embedTextsBatch(windows, {
        model,
        apiKey: geminiKey,
        taskType: "RETRIEVAL_QUERY",
        outputDimensionality: RAG_EMBEDDING_DIMENSION,
        signal: abort.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    // Use low floor (0.3) during evaluation so we can inspect the full similarity curve.
    const rawMatches = await Promise.all(
      vectors.map((v) => store.matchChunks(v, 0.3, topK)),
    );
    const merged = mergeRagMatches(rawMatches, 0.3, topK);
    const top = merged[0];
    results.push({
      id: item.id,
      expected: item.expected,
      label: item.label,
      topSimilarity: top?.similarity ?? 0,
      topPolarity: top?.polarity ?? "none",
      topTitle: top?.title ?? "-",
      matches: merged,
    });
  }

  console.log("\n=== Per-Case Top Match ===");
  for (const r of results) {
    console.log(
      `${r.id.padEnd(8)} [${r.expected.padEnd(6)}] top=${r.topSimilarity.toFixed(3)} (${r.topPolarity.padEnd(17)}) ${r.label} -> ${r.topTitle}`,
    );
  }

  console.log("\n=== Threshold Sweep (0.55 ~ 0.80) ===");
  for (const th of [0.55, 0.6, 0.65, 0.68, 0.7, 0.72, 0.75, 0.8]) {
    const riskMatched = results.filter(
      (r) =>
        r.expected === "risk" &&
        r.matches.some(
          (m) => m.similarity >= th && m.polarity === "risk_indicator",
        ),
    ).length;
    const safeRiskOnlyHit = results.filter(
      (r) =>
        r.expected === "normal" &&
        r.matches.some(
          (m) => m.similarity >= th && m.polarity === "risk_indicator",
        ) &&
        !r.matches.some(
          (m) => m.similarity >= th && m.polarity === "boundary_non_risk",
        ),
    ).length;
    const safeBoundaryHit = results.filter(
      (r) =>
        r.expected === "normal" &&
        r.matches.some(
          (m) => m.similarity >= th && m.polarity === "boundary_non_risk",
        ),
    ).length;
    console.log(
      `threshold=${th.toFixed(2)} | risk_indicator recall=${riskMatched}/12 | safe boundary_guard=${safeBoundaryHit}/12 | safe unguarded_risk_hit=${safeRiskOnlyHit}/12`,
    );
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
