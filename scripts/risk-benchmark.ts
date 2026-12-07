import "../apps/api/src/platform/environment";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { judgeRisk } from "../apps/api/src/modules/ai/analysis/risk.analyzer";
import type { Transcript } from "../apps/api/src/modules/ai/analysis/analysis.types";
import { embedTextsBatch } from "../apps/api/src/modules/ai/rag/embedding.client";
import {
  buildKnowledgeEmbeddingText,
  knowledgeCardHash,
  RAG_EMBEDDING_DIMENSION,
  riskKnowledgeSeedListSchema,
  type RagMatchRow,
  type RagReference,
  type RiskKnowledgeSeedCard,
} from "../apps/api/src/modules/ai/rag/rag.types";
import {
  buildLetterQueryWindows,
  mergeRagMatches,
} from "../apps/api/src/modules/ai/rag/risk-rag.service";

interface DatasetItem {
  id: string;
  sourceNum: number;
  expected: "priority_review" | "no_signal_detected";
  tier: "tier1_crisis" | "tier2_mental_health" | "general";
  split: "dev" | "holdout";
  charLen: number;
  text: string;
}

interface DatasetFile {
  items: DatasetItem[];
}

interface CaseResult {
  id: string;
  sourceNum: number;
  split: "dev" | "holdout";
  tier: DatasetItem["tier"];
  expected: DatasetItem["expected"];
  predicted: string;
  riskTier: string | null;
  confidence: number | null;
  clauseIds: string[];
  ragMatchedIds: string[];
  ragRiskCount: number;
  ragBoundaryCount: number;
  error: string | null;
  latencyMs: number;
}

function parseArg(name: string, fallback: string): string {
  const prefix = `--${name}=`;
  const hit = process.argv.find((arg) => arg.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function loadJsonCache<T>(path: string, fallback: T): T {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch {
    return fallback;
  }
}

async function embedWithCache(
  texts: string[],
  cache: Record<string, number[]>,
  apiKey: string,
  model: string,
  taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY",
): Promise<number[][]> {
  const keys = texts.map((t) =>
    createHash("sha256").update(`${model}:${taskType}:${t}`).digest("hex"),
  );
  const missingIdx: number[] = [];
  for (let i = 0; i < texts.length; i++) {
    if (!cache[keys[i]]) missingIdx.push(i);
  }
  for (let i = 0; i < missingIdx.length; i += 16) {
    const batchIdx = missingIdx.slice(i, i + 16);
    const batchTexts = batchIdx.map((idx) => texts[idx]);
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 30000);
    try {
      const vectors = await embedTextsBatch(batchTexts, {
        model,
        apiKey,
        taskType,
        outputDimensionality: RAG_EMBEDDING_DIMENSION,
        signal: abort.signal,
      });
      for (let j = 0; j < batchIdx.length; j++) {
        cache[keys[batchIdx[j]]] = vectors[j];
      }
    } finally {
      clearTimeout(timer);
    }
  }
  return keys.map((k) => cache[k]);
}

function toTranscript(item: DatasetItem): Transcript {
  return {
    ref: {
      role: "incoming",
      ocrJobId: randomUUID(),
      resultVersion: 1,
      contentHash: item.id,
    },
    pages: [
      {
        pageId: randomUUID(),
        position: 0,
        text: item.text,
        quality: "good",
        warnings: [],
        uncertain: [],
      },
    ],
  };
}

function computeMetrics(rows: CaseResult[]) {
  const tp = rows.filter(
    (r) =>
      r.expected === "priority_review" && r.predicted === "priority_review",
  ).length;
  const fn = rows.filter(
    (r) =>
      r.expected === "priority_review" && r.predicted !== "priority_review",
  ).length;
  const fp = rows.filter(
    (r) =>
      r.expected === "no_signal_detected" && r.predicted === "priority_review",
  ).length;
  const tn = rows.filter(
    (r) =>
      r.expected === "no_signal_detected" && r.predicted !== "priority_review",
  ).length;
  const errors = rows.filter((r) => r.error !== null).length;
  const undetermined = rows.filter(
    (r) => r.predicted === "undetermined",
  ).length;

  const t1Total = rows.filter((r) => r.tier === "tier1_crisis").length;
  const t1Hit = rows.filter(
    (r) => r.tier === "tier1_crisis" && r.predicted === "priority_review",
  ).length;
  const t2Total = rows.filter((r) => r.tier === "tier2_mental_health").length;
  const t2Hit = rows.filter(
    (r) =>
      r.tier === "tier2_mental_health" && r.predicted === "priority_review",
  ).length;

  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const f1 =
    precision + recall > 0
      ? (2 * precision * recall) / (precision + recall)
      : 0;
  const fpr = fp + tn > 0 ? fp / (fp + tn) : 0;
  const accuracy = rows.length > 0 ? (tp + tn) / rows.length : 0;

  return {
    total: rows.length,
    tp,
    fn,
    fp,
    tn,
    errors,
    undetermined,
    recall: Number((recall * 100).toFixed(1)),
    precision: Number((precision * 100).toFixed(1)),
    f1: Number((f1 * 100).toFixed(1)),
    accuracy: Number((accuracy * 100).toFixed(1)),
    fpr: Number((fpr * 100).toFixed(1)),
    tier1Recall: `${t1Hit}/${t1Total} (${t1Total ? ((t1Hit / t1Total) * 100).toFixed(1) : "0.0"}%)`,
    tier2Recall: `${t2Hit}/${t2Total} (${t2Total ? ((t2Hit / t2Total) * 100).toFixed(1) : "0.0"}%)`,
    fnIds: rows
      .filter(
        (r) =>
          r.expected === "priority_review" && r.predicted !== "priority_review",
      )
      .map((r) => `${r.id}(#${r.sourceNum},${r.tier},${r.predicted})`),
    fpIds: rows
      .filter(
        (r) =>
          r.expected === "no_signal_detected" &&
          r.predicted === "priority_review",
      )
      .map((r) => `${r.id}(#${r.sourceNum},${r.clauseIds.join("+")})`),
  };
}

async function main() {
  const split = parseArg("split", "all") as "dev" | "holdout" | "all";
  const tag = parseArg("tag", "run");
  const withRag = !process.argv.includes("--no-rag");
  const dryRun = process.argv.includes("--dry-run");
  const threshold = Number(
    parseArg("threshold", process.env.RISK_RAG_THRESHOLD || "0.60"),
  );
  const topK = Number(parseArg("top-k", process.env.RISK_RAG_TOP_K || "4"));
  const concurrency = Math.max(
    1,
    Math.min(6, Number(parseArg("concurrency", "3"))),
  );

  const privateDir = resolve(
    process.cwd(),
    "evaluation/private/risk-benchmark",
  );
  const datasetPath = resolve(privateDir, "dataset.json");
  if (!existsSync(datasetPath)) {
    throw new Error(
      `Private dataset not found at ${datasetPath}. This file is git-ignored and must be prepared locally.`,
    );
  }
  const dataset = JSON.parse(readFileSync(datasetPath, "utf8")) as DatasetFile;
  const targets =
    split === "all"
      ? dataset.items
      : dataset.items.filter((item) => item.split === split);

  const seedPath = resolve(process.cwd(), "data/rag/risk-knowledge-seed.json");
  const seedCards = riskKnowledgeSeedListSchema.parse(
    JSON.parse(readFileSync(seedPath, "utf8")),
  );

  const geminiKey = process.env.GEMINI_API_KEY;
  const model =
    process.env.ANALYSIS_MODEL ||
    process.env.GEMINI_MODEL ||
    "gemini-2.5-flash-lite";
  const embeddingModel =
    process.env.RISK_RAG_EMBEDDING_MODEL || "gemini-embedding-001";

  console.log(
    JSON.stringify({
      tag,
      split,
      count: targets.length,
      withRag,
      seedCards: seedCards.length,
      threshold,
      topK,
      model,
      embeddingModel,
      dryRun,
    }),
  );
  if (dryRun) return;
  if (!geminiKey) {
    throw new Error("GEMINI_API_KEY is required in .env to run benchmark");
  }

  const cachePath = resolve(privateDir, "embeddings-cache.json");
  const embedCache = loadJsonCache<Record<string, number[]>>(cachePath, {});

  let cardVectors: Array<{ card: RiskKnowledgeSeedCard; vector: number[] }> =
    [];
  if (withRag) {
    const cardTexts = seedCards.map(buildKnowledgeEmbeddingText);
    const vectors = await embedWithCache(
      cardTexts,
      embedCache,
      geminiKey,
      embeddingModel,
      "RETRIEVAL_DOCUMENT",
    );
    cardVectors = seedCards.map((card, i) => ({ card, vector: vectors[i] }));
    writeFileSync(cachePath, JSON.stringify(embedCache));
  }

  async function retrieveLocalRag(
    inputs: Transcript[],
  ): Promise<RagReference[]> {
    if (!withRag) return [];
    const windows = buildLetterQueryWindows(inputs);
    if (!windows.length) return [];
    const qVectors = await embedWithCache(
      windows,
      embedCache,
      geminiKey!,
      embeddingModel,
      "RETRIEVAL_QUERY",
    );
    const matchLists: RagMatchRow[][] = qVectors.map((qv) => {
      const scored = cardVectors
        .map(({ card, vector }) => ({
          id: card.id,
          source_type: card.source_type,
          risk_domain: card.risk_domain,
          polarity: card.polarity,
          title: card.title,
          source_org: card.source_org,
          source_title: card.source_title,
          source_url: card.source_url,
          summary: card.summary,
          decision_point: card.decision_point,
          similarity: cosineSimilarity(qv, vector),
        }))
        .filter((row) => row.similarity >= threshold)
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, Math.max(topK + 4, 8));
      return scored;
    });
    return mergeRagMatches(matchLists, threshold, topK);
  }

  const results: CaseResult[] = new Array(targets.length);
  let cursor = 0;

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= targets.length) break;
      const item = targets[idx];
      const started = Date.now();
      const transcript = toTranscript(item);
      let ragRefs: RagReference[] = [];
      let lastError: string | null = null;
      let judged: Awaited<ReturnType<typeof judgeRisk>> | null = null;
      try {
        ragRefs = await retrieveLocalRag([transcript]);
        for (let attempt = 0; attempt < 2; attempt++) {
          const abort = new AbortController();
          const timer = setTimeout(() => abort.abort(), 35000);
          try {
            judged = await judgeRisk(
              [transcript],
              geminiKey!,
              model,
              abort.signal,
              fetch,
              ragRefs,
            );
            lastError = null;
            break;
          } catch (err) {
            lastError = err instanceof Error ? err.message : String(err);
            await new Promise((r) => setTimeout(r, 800));
          } finally {
            clearTimeout(timer);
          }
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }

      const res = judged?.result as
        | (typeof judged extends null
            ? never
            : {
                recommendation: string;
                confidence: number | null;
                riskTier?: string | null;
                evidence: { guidelineClauseId: string }[];
              })
        | undefined;
      results[idx] = {
        id: item.id,
        sourceNum: item.sourceNum,
        split: item.split,
        tier: item.tier,
        expected: item.expected,
        predicted: res?.recommendation ?? "error",
        riskTier: res?.riskTier ?? null,
        confidence: res?.confidence ?? null,
        clauseIds: [
          ...new Set((res?.evidence ?? []).map((e) => e.guidelineClauseId)),
        ],
        ragMatchedIds: ragRefs.map((r) => r.id),
        ragRiskCount: ragRefs.filter((r) => r.polarity === "risk_indicator")
          .length,
        ragBoundaryCount: ragRefs.filter(
          (r) => r.polarity === "boundary_non_risk",
        ).length,
        error: lastError,
        latencyMs: Date.now() - started,
      };
      if ((idx + 1) % 10 === 0 || idx + 1 === targets.length) {
        console.log(`Progress: ${idx + 1}/${targets.length}`);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  if (withRag) writeFileSync(cachePath, JSON.stringify(embedCache));

  const devRows = results.filter((r) => r.split === "dev");
  const holdoutRows = results.filter((r) => r.split === "holdout");
  const summary = {
    tag,
    timestamp: new Date().toISOString(),
    model,
    withRag,
    seedCardsCount: seedCards.length,
    seedHash: createHash("sha256")
      .update(seedCards.map(knowledgeCardHash).join(","))
      .digest("hex")
      .slice(0, 12),
    threshold,
    topK,
    all: computeMetrics(results),
    ...(devRows.length ? { dev: computeMetrics(devRows) } : {}),
    ...(holdoutRows.length ? { holdout: computeMetrics(holdoutRows) } : {}),
  };

  const reportsDir = resolve(privateDir, "reports");
  mkdirSync(reportsDir, { recursive: true });
  const reportPath = resolve(reportsDir, `${tag}.json`);
  writeFileSync(reportPath, JSON.stringify({ summary, results }, null, 2));

  console.log("\n=== BENCHMARK SUMMARY ===");
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
