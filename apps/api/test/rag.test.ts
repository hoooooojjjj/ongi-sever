import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite/vector";
import {
  buildKnowledgeEmbeddingText,
  formatPgVector,
  knowledgeCardHash,
  RAG_EMBEDDING_DIMENSION,
  riskKnowledgeSeedListSchema,
  type RagMatchRow,
  type RagReference,
} from "../src/modules/ai/rag/rag.types";
import {
  buildLetterQueryWindows,
  mergeRagMatches,
  RiskRagService,
  type RiskRagStore,
} from "../src/modules/ai/rag/risk-rag.service";
import { judgeRisk } from "../src/modules/ai/analysis/risk.analyzer";
import type { Transcript } from "../src/modules/ai/analysis/analysis.types";
import { config } from "./support";

function unitVector(hotIndex: number, secondaryIndex?: number): number[] {
  const vec = new Array<number>(RAG_EMBEDDING_DIMENSION).fill(0);
  if (secondaryIndex === undefined) {
    vec[hotIndex] = 1;
    return vec;
  }
  vec[hotIndex] = 0.8;
  vec[secondaryIndex] = 0.6;
  return vec;
}

function sampleTranscript(text: string): Transcript {
  return {
    ref: {
      role: "incoming",
      ocrJobId: randomUUID(),
      resultVersion: 1,
      contentHash: "test",
    },
    pages: [
      {
        pageId: randomUUID(),
        position: 0,
        text,
        quality: "good",
        warnings: [],
        uncertain: [],
      },
    ],
  };
}

test("RAG seed schema validates risk/boundary cards and builds deterministic hashes", () => {
  const sampleCards = [
    {
      id: "synthetic-risk-signal",
      source_type: "official_guideline",
      risk_domain: "자살·자해 위험",
      polarity: "risk_indicator",
      title: "합성 위험 신호 카드",
      source_org: "공개 가이드라인 예시",
      source_title: "위기 개입 기준 예시",
      source_url: "https://example.test/guideline",
      summary: "명시적 자살 의도 표현을 확인하기 위한 합성 테스트 카드입니다.",
      decision_point:
        "구체적 의도나 실행 암시가 있으면 우선 검토로 추천합니다.",
      example_expressions: ["지금 당장 삶을 끝내고 싶어요. (합성 예시)"],
      counter_examples: ["요즘 시험 때문에 지쳐요. (일반 고민 예시)"],
    },
    {
      id: "synthetic-boundary-everyday",
      source_type: "official_guideline",
      risk_domain: "일반 스트레스·번아웃 경계",
      polarity: "boundary_non_risk",
      title: "합성 일상 피로 반례 카드",
      source_org: "공개 가이드라인 예시",
      source_title: "일상 스트레스 구분 예시",
      source_url: null,
      summary: "일상 피로와 위기 신호를 구분하기 위한 합성 테스트 카드입니다.",
      decision_point:
        "위기 정황 없이 단순 피로만 호소하면 일반 고민으로 구분합니다.",
      example_expressions: ["이번 주 야근이 많아 피곤해 죽겠어요. (합성 예시)"],
      counter_examples: ["계속 사라지고 싶다는 생각이 들어요. (위험 예시)"],
    },
  ];
  const cards = riskKnowledgeSeedListSchema.parse(sampleCards);
  assert.equal(cards.length, 2);
  const riskCount = cards.filter((c) => c.polarity === "risk_indicator").length;
  const boundaryCount = cards.filter(
    (c) => c.polarity === "boundary_non_risk",
  ).length;
  assert.equal(riskCount, 1);
  assert.equal(boundaryCount, 1);
  const text = buildKnowledgeEmbeddingText(cards[0]);
  assert.ok(text.includes(cards[0].title));
  assert.ok(text.includes(cards[0].example_expressions[0]));
  assert.equal(knowledgeCardHash(cards[0]), knowledgeCardHash(cards[0]));
  assert.notEqual(knowledgeCardHash(cards[0]), knowledgeCardHash(cards[1]));
});

test("pgvector migration creates table, HNSW index, RLS privileges and cosine similarity RPC across all 3 tiers", async () => {
  const db = await PGlite.create({ extensions: { vector } });
  try {
    await db.exec(
      "create role anon; create role authenticated; create role service_role bypassrls;",
    );
    const sql = readFileSync(
      new URL(
        "../../../supabase/migrations/202612030001_risk_rag_pgvector.sql",
        import.meta.url,
      ),
      "utf8",
    );
    await db.exec(sql);

    const rights = await db.query<{
      anon_select: boolean;
      auth_rpc: boolean;
    }>(
      `select
        has_table_privilege('anon', 'public.risk_knowledge_chunks', 'select') as anon_select,
        has_function_privilege('authenticated', 'public.match_risk_knowledge_chunks(extensions.vector,double precision,integer,text[])', 'execute') as auth_rpc`,
    );
    assert.equal(rights.rows[0].anon_select, false);
    assert.equal(rights.rows[0].auth_rpc, false);

    const rows = [
      {
        id: "official-high",
        source_type: "official_guideline",
        risk_domain: "자살·자해 위험",
        polarity: "risk_indicator",
        title: "현재 자살 의도",
        embedding: formatPgVector(unitVector(0)),
        status: "active",
      },
      {
        id: "staff-near",
        source_type: "staff_confirmed_case",
        risk_domain: "자살·자해 위험",
        polarity: "risk_indicator",
        title: "직원 확정 경계 사례",
        embedding: formatPgVector(unitVector(0, 1)),
        status: "active",
      },
      {
        id: "academic-far",
        source_type: "academic_case",
        risk_domain: "비위험 경계·문맥",
        polarity: "boundary_non_risk",
        title: "관련 없는 문맥",
        embedding: formatPgVector(unitVector(5)),
        status: "active",
      },
      {
        id: "archived-card",
        source_type: "official_guideline",
        risk_domain: "자살·자해 위험",
        polarity: "risk_indicator",
        title: "보관된 구버전 기준",
        embedding: formatPgVector(unitVector(0)),
        status: "archived",
      },
    ];
    for (const r of rows) {
      await db.query(
        `insert into public.risk_knowledge_chunks
          (id, source_type, risk_domain, polarity, title, source_org, source_title, source_url, summary, decision_point, example_expressions, counter_examples, content_hash, embedding, status)
         values ($1,$2,$3,$4,$5,'기관','문서',null,'요약','포인트','["예시"]'::jsonb,'[]'::jsonb,'hash',$6::extensions.vector,$7)`,
        [
          r.id,
          r.source_type,
          r.risk_domain,
          r.polarity,
          r.title,
          r.embedding,
          r.status,
        ],
      );
    }

    const queryVec = formatPgVector(unitVector(0));
    const matched = await db.query<RagMatchRow>(
      `select * from public.match_risk_knowledge_chunks($1::extensions.vector, $2, $3)`,
      [queryVec, 0.68, 4],
    );
    assert.deepEqual(
      matched.rows.map((r) => r.id),
      ["official-high", "staff-near"],
    );
    assert.ok(matched.rows[0].similarity > 0.99);
    assert.ok(
      matched.rows[1].similarity > 0.79 && matched.rows[1].similarity < 0.81,
    );
  } finally {
    await db.close();
  }
});

test("RiskRagService builds sliding windows, merges max similarities, enforces threshold and fails safe on errors", async () => {
  const longText = Array.from(
    { length: 20 },
    (_, i) => `테스트 문장 번호 ${i + 1}입니다.`,
  ).join(" ");
  const windows = buildLetterQueryWindows([sampleTranscript(longText)], 12);
  assert.equal(windows.length, 12);
  assert.ok(windows[0].includes("번호 1입니다."));
  assert.ok(windows.at(-1)!.includes("번호 20입니다."));

  const merged = mergeRagMatches(
    [
      [
        {
          id: "card-a",
          source_type: "official_guideline",
          risk_domain: "자살·자해 위험",
          polarity: "risk_indicator",
          title: "카드 A",
          source_org: "기관",
          source_title: "지침",
          source_url: null,
          summary: "요약",
          decision_point: "포인트",
          similarity: 0.72,
        },
        {
          id: "card-low",
          source_type: "academic_case",
          risk_domain: "비위험 경계·문맥",
          polarity: "boundary_non_risk",
          title: "임계치 미달",
          source_org: "연구",
          source_title: "논문",
          source_url: null,
          summary: "요약",
          decision_point: "포인트",
          similarity: 0.61,
        },
      ],
      [
        {
          id: "card-a",
          source_type: "official_guideline",
          risk_domain: "자살·자해 위험",
          polarity: "risk_indicator",
          title: "카드 A",
          source_org: "기관",
          source_title: "지침",
          source_url: null,
          summary: "요약",
          decision_point: "포인트",
          similarity: 0.89,
        },
      ],
    ],
    0.68,
    4,
  );
  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, "card-a");
  assert.equal(merged[0].similarity, 0.89);

  // Disabled by default -> returns [] without touching fetch or store
  let storeCalls = 0;
  const store: RiskRagStore = {
    matchChunks: async () => {
      storeCalls++;
      return [];
    },
  };
  const disabledService = new RiskRagService(
    config({ RISK_MODE: "temporary", GEMINI_API_KEY: "synthetic" }),
    store,
  );
  assert.deepEqual(
    await disabledService.retrieve([sampleTranscript("힘들어요.")]),
    [],
  );
  assert.equal(storeCalls, 0);

  // Enabled -> retrieves and merges; DB error falls back cleanly to []
  const enabledCfg = config({
    RISK_MODE: "temporary",
    GEMINI_API_KEY: "synthetic",
    RISK_RAG_ENABLED: "true",
    RISK_RAG_THRESHOLD: "0.68",
    RISK_RAG_TOP_K: "4",
  });
  const okStore: RiskRagStore = {
    matchChunks: async () => [
      {
        id: "kfsp-test-01",
        source_type: "official_guideline",
        risk_domain: "자살·자해 위험",
        polarity: "risk_indicator",
        title: "간접 소멸 욕구",
        source_org: "한국생명존중희망재단",
        source_title: "가이드 (2024)",
        source_url: "https://example.org/guide",
        summary: "요약",
        decision_point: "포인트",
        similarity: 0.86,
      },
    ],
  };
  const embedFetch: typeof fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    return Response.json({
      embeddings: body.requests.map(() => ({ values: unitVector(0) })),
    });
  };
  const okService = new RiskRagService(enabledCfg, okStore);
  const refs = await okService.retrieve(
    [sampleTranscript("그냥 사라지고 싶어요. 아무도 모르게요.")],
    embedFetch,
  );
  assert.equal(refs.length, 1);
  assert.equal(refs[0].id, "kfsp-test-01");
  assert.equal(refs[0].similarity, 0.86);

  const failingStore: RiskRagStore = {
    matchChunks: async () => {
      throw new Error("RAG_DB_DOWN");
    },
  };
  const failSafeService = new RiskRagService(enabledCfg, failingStore);
  assert.deepEqual(
    await failSafeService.retrieve(
      [sampleTranscript("그냥 사라지고 싶어요.")],
      embedFetch,
    ),
    [],
  );
});

test("judgeRisk links evidence 1:1 to risk_indicator RAG references and hides boundary_non_risk cards from output", async () => {
  const t = sampleTranscript(
    "아무것도 하고 싶지 않아요. 그냥 사라지고 싶어요.",
  );
  const riskRef: RagReference = {
    id: "va-dod-current-suicidal-intent",
    sourceType: "official_guideline",
    riskDomain: "자살·자해 위험",
    polarity: "risk_indicator",
    title: "현재 자살 의도·안전 유지 어려움",
    sourceOrg: "미국 보훈부·국방부",
    sourceTitle: "임상진료지침 (2024)",
    sourceUrl: "https://example.org/va-dod",
    summary: "현재 자살 의도와 안전 유지 어려움을 핵심 위험 신호로 본다.",
    decisionPoint: "현재 시점 의도 여부 확인",
    similarity: 0.84,
  };
  const boundaryRef: RagReference = {
    id: "boundary-idiom-01",
    sourceType: "academic_case",
    riskDomain: "비위험 경계·문맥",
    polarity: "boundary_non_risk",
    title: "관용 표현과 일시적 과장",
    sourceOrg: "연구팀",
    sourceTitle: "경계 연구 (2024)",
    sourceUrl: null,
    summary: "일상 과장은 고위험으로 단정하지 않는다.",
    decisionPoint: "관용구 여부 확인",
    similarity: 0.72,
  };
  let sawReferenceKnowledge = false;
  let sawBoundaryInstruction = false;
  let referenceEnumIds: string[] = [];
  const judged = await judgeRisk(
    [t],
    "synthetic",
    "gemini-test",
    new AbortController().signal,
    async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      const sysText = String(body.systemInstruction.parts[0].text);
      const userPayload = JSON.parse(body.contents[0].parts[0].text);
      sawBoundaryInstruction = sysText.includes("boundary_non_risk");
      sawReferenceKnowledge =
        Array.isArray(userPayload.referenceKnowledge) &&
        userPayload.referenceKnowledge.length === 2;
      referenceEnumIds =
        body.generationConfig.responseJsonSchema.properties.evidence.items
          .properties.referenceId.anyOf[0].enum;
      const page = userPayload.pages[0];
      return Response.json({
        candidates: [
          {
            finishReason: "STOP",
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    recommendation: "priority_review",
                    summary: "소멸 욕구 표현이 확인됩니다.",
                    confidence: 87,
                    evidence: [
                      {
                        segmentId: page.segments[1].segmentId,
                        guidelineClauseId: "R1",
                        reason: "삶에서의 소멸을 바라는 간접 표현",
                        referenceId: "va-dod-current-suicidal-intent",
                        referenceSummary:
                          "미국 보훈부 지침은 현재 시점의 소멸·자살 의도를 즉각 검토 대상으로 봅니다. 이 편지에서도 사라지고 싶다는 표현이 나타나 우선 확인이 필요합니다.",
                      },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      });
    },
    [riskRef, boundaryRef],
  );
  assert.equal(sawReferenceKnowledge, true);
  assert.equal(sawBoundaryInstruction, true);
  assert.deepEqual(referenceEnumIds, ["va-dod-current-suicidal-intent"]);
  assert.equal(judged.analyzer.promptVersion, "risk-checklist-rag-v5");
  assert.equal(judged.result.recommendation, "priority_review");
  assert.equal(
    judged.result.evidence[0].referenceId,
    "va-dod-current-suicidal-intent",
  );
  assert.equal(
    judged.result.evidence[0].referenceSummary,
    "미국 보훈부 지침은 현재 시점의 소멸·자살 의도를 즉각 검토 대상으로 봅니다. 이 편지에서도 사라지고 싶다는 표현이 나타나 우선 확인이 필요합니다.",
  );
  assert.deepEqual(
    (judged.result as { ragReferences?: RagReference[] }).ragReferences,
    [riskRef],
  );
});

test("buildLetterQueryWindows guarantees tail windows on long letters and mergeRagMatches preserves balanced risk + boundary slots", () => {
  const longText = Array.from(
    { length: 30 },
    (_, i) => `긴 편지 문장 번호 ${i + 1}입니다.`,
  ).join(" ");
  const windows = buildLetterQueryWindows([sampleTranscript(longText)], 12);
  assert.equal(windows.length, 12);
  assert.ok(windows[0].includes("번호 1입니다."));
  assert.ok(windows.at(-2)!.includes("번호 28입니다."));
  assert.ok(windows.at(-1)!.includes("번호 30입니다."));

  const makeRow = (
    id: string,
    polarity: "risk_indicator" | "boundary_non_risk",
    similarity: number,
  ): RagMatchRow => ({
    id,
    source_type: "official_guideline",
    risk_domain: "자살·자해 위험",
    polarity,
    title: id,
    source_org: "기관",
    source_title: "지침",
    source_url: null,
    summary: "요약",
    decision_point: "포인트",
    similarity,
  });

  const merged = mergeRagMatches(
    [
      [
        makeRow("b1", "boundary_non_risk", 0.92),
        makeRow("b2", "boundary_non_risk", 0.9),
        makeRow("b3", "boundary_non_risk", 0.88),
        makeRow("r1", "risk_indicator", 0.85),
        makeRow("r2", "risk_indicator", 0.82),
        makeRow("r3", "risk_indicator", 0.79),
      ],
    ],
    0.6,
    2,
    2,
  );
  assert.deepEqual(
    merged.map((m) => m.id),
    ["b1", "b2", "r1", "r2"],
  );
});
