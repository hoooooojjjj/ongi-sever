import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CONFIG } from "../../../platform/common/tokens";
import type { Config } from "../../../platform/config";
import type { Transcript } from "../analysis/analysis.types";
import { embedTextsBatch } from "./embedding.client";
import {
  formatPgVector,
  RAG_EMBEDDING_DIMENSION,
  type RagMatchRow,
  type RagReference,
} from "./rag.types";

export const RISK_RAG_STORE = Symbol("RISK_RAG_STORE");

export interface RiskRagStore {
  matchChunks(
    queryEmbedding: readonly number[],
    threshold: number,
    count: number,
  ): Promise<RagMatchRow[]>;
}

export class SupabaseRiskRagStore implements RiskRagStore {
  constructor(private readonly db: SupabaseClient) {}

  async matchChunks(
    queryEmbedding: readonly number[],
    threshold: number,
    count: number,
  ): Promise<RagMatchRow[]> {
    const { data, error } = await this.db.rpc("match_risk_knowledge_chunks", {
      p_query_embedding: formatPgVector(queryEmbedding),
      p_match_threshold: threshold,
      p_match_count: count,
    });
    if (error) {
      throw new Error(
        error.code && /^[A-Z0-9]{5,12}$/.test(error.code)
          ? `RAG_DB_${error.code}`
          : "RAG_DB_ERROR",
      );
    }
    return Array.isArray(data) ? (data as RagMatchRow[]) : [];
  }
}

/**
 * Splits incoming letter pages into overlapping 2-sentence windows (plus short single-sentence fallback)
 * so a single critical sentence inside a long letter is not diluted by greetings or background paragraphs.
 */
export function buildLetterQueryWindows(
  inputs: readonly Transcript[],
  maxWindows = 20,
): string[] {
  const sentences: string[] = [];
  const segmenter = new Intl.Segmenter("ko", { granularity: "sentence" });
  for (const input of inputs) {
    for (const page of input.pages) {
      for (const line of page.text.matchAll(/[^\r\n]+/gu)) {
        for (const seg of segmenter.segment(line[0])) {
          const cleaned = seg.segment
            .replace(/\[판독불가\]/g, " ")
            .replace(/\s+/g, " ")
            .trim();
          if (cleaned.length >= 4) {
            sentences.push(cleaned.slice(0, 400));
          }
        }
      }
    }
  }
  if (!sentences.length) return [];
  if (sentences.length <= 2) {
    return [sentences.join(" ")];
  }
  const windows: string[] = [];
  for (let i = 0; i < sentences.length - 1; i++) {
    windows.push(`${sentences[i]} ${sentences[i + 1]}`.slice(0, 600));
  }
  if (windows.length <= maxWindows) return windows;
  // Guarantee first window + last 2 windows (where crisis disclosures often appear),
  // and evenly sample remaining slots across the interior.
  const pickedIndices = new Set<number>([
    0,
    Math.max(0, windows.length - 2),
    windows.length - 1,
  ]);
  const interiorTarget = Math.max(0, maxWindows - pickedIndices.size);
  const interiorSpan = Math.max(1, windows.length - 3);
  for (let i = 1; i <= interiorTarget; i++) {
    const idx = Math.min(
      windows.length - 3,
      Math.max(1, Math.round((i * interiorSpan) / (interiorTarget + 1))),
    );
    pickedIndices.add(idx);
  }
  const sampled: string[] = [];
  for (const idx of [...pickedIndices].sort((a, b) => a - b)) {
    const item = windows[idx];
    if (item && !sampled.includes(item)) sampled.push(item);
  }
  return sampled;
}

export function mergeRagMatches(
  matchLists: readonly (readonly RagMatchRow[])[],
  threshold: number,
  topK: number,
  maxBoundary = 2,
): RagReference[] {
  const bestById = new Map<string, RagMatchRow>();
  for (const list of matchLists) {
    for (const row of list) {
      if (
        !row ||
        typeof row.id !== "string" ||
        typeof row.similarity !== "number" ||
        !Number.isFinite(row.similarity) ||
        row.similarity < threshold
      ) {
        continue;
      }
      const prev = bestById.get(row.id);
      if (!prev || row.similarity > prev.similarity) {
        bestById.set(row.id, row);
      }
    }
  }
  const bySimilarity = (a: RagMatchRow, b: RagMatchRow) =>
    b.similarity - a.similarity || a.id.localeCompare(b.id);
  const riskRows = [...bestById.values()]
    .filter((row) => row.polarity === "risk_indicator")
    .sort(bySimilarity)
    .slice(0, Math.max(1, topK));
  const boundaryRows = [...bestById.values()]
    .filter((row) => row.polarity === "boundary_non_risk")
    .sort(bySimilarity)
    .slice(0, Math.max(0, maxBoundary));
  return [...riskRows, ...boundaryRows].sort(bySimilarity).map((row) => ({
    id: row.id,
    sourceType: row.source_type,
    riskDomain: row.risk_domain,
    polarity: row.polarity,
    title: row.title,
    sourceOrg: row.source_org,
    sourceTitle: row.source_title,
    sourceUrl: row.source_url ?? null,
    summary: row.summary,
    decisionPoint: row.decision_point,
    similarity: Math.min(1, Math.max(0, Number(row.similarity.toFixed(4)))),
  }));
}

@Injectable()
export class RiskRagService {
  private readonly log = new Logger("RiskRagService");

  constructor(
    @Inject(CONFIG) private readonly config: Config,
    @Optional() @Inject(RISK_RAG_STORE) private readonly store?: RiskRagStore,
  ) {}

  async retrieve(
    inputs: readonly Transcript[],
    fetcher: typeof fetch = fetch,
  ): Promise<RagReference[]> {
    if (
      !this.config.RISK_RAG_ENABLED ||
      !this.store ||
      !this.config.GEMINI_API_KEY
    ) {
      return [];
    }
    const windows = buildLetterQueryWindows(inputs);
    if (!windows.length) return [];

    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const work = async () => {
        const vectors = await embedTextsBatch(windows, {
          model: this.config.RISK_RAG_EMBEDDING_MODEL,
          apiKey: this.config.GEMINI_API_KEY,
          taskType: "RETRIEVAL_QUERY",
          outputDimensionality: RAG_EMBEDDING_DIMENSION,
          signal: abort.signal,
          fetcher,
        });
        const matches = await Promise.all(
          vectors.map((vector) =>
            this.store!.matchChunks(
              vector,
              this.config.RISK_RAG_THRESHOLD,
              this.config.RISK_RAG_TOP_K,
            ),
          ),
        );
        return mergeRagMatches(
          matches,
          this.config.RISK_RAG_THRESHOLD,
          this.config.RISK_RAG_TOP_K,
        );
      };
      return await Promise.race([
        work(),
        new Promise<RagReference[]>((_, reject) => {
          timer = setTimeout(() => {
            abort.abort();
            reject(new Error("RAG_RETRIEVAL_TIMEOUT"));
          }, this.config.RISK_RAG_TIMEOUT_MS);
        }),
      ]);
    } catch (error) {
      // Fail-Safe: never block high-risk letter analysis if RAG embedding/DB fails.
      const code =
        error instanceof Error && /^[A-Z0-9_]+$/.test(error.message)
          ? error.message
          : "RAG_RETRIEVAL_FAILED";
      this.log.warn(`Risk RAG fallback to standalone risk analysis (${code})`);
      return [];
    } finally {
      if (timer) clearTimeout(timer);
      abort.abort();
    }
  }
}
