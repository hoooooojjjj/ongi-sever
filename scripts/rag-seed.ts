import "../apps/api/src/platform/environment";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { embedTextsBatch } from "../apps/api/src/modules/ai/rag/embedding.client";
import {
  buildKnowledgeEmbeddingText,
  formatPgVector,
  knowledgeCardHash,
  RAG_EMBEDDING_DIMENSION,
  riskKnowledgeSeedListSchema,
} from "../apps/api/src/modules/ai/rag/rag.types";

const SEED_PATH = resolve(
  process.cwd(),
  process.argv.slice(2).find((arg) => !arg.startsWith("--")) ||
    "data/rag/risk-knowledge-seed.json",
);
const BATCH_SIZE = 16;

async function main() {
  if (!existsSync(SEED_PATH)) {
    throw new Error(
      `RAG seed file not found: ${SEED_PATH}. Pass a private local JSON file matching riskKnowledgeSeedListSchema (apps/api/src/modules/ai/rag/rag.types.ts) as an argument.`,
    );
  }
  const raw = JSON.parse(readFileSync(SEED_PATH, "utf8"));
  const cards = riskKnowledgeSeedListSchema.parse(raw);
  const dryRun = process.argv.includes("--dry-run");
  console.log(
    `Validated ${cards.length} RAG knowledge cards from ${SEED_PATH}`,
  );
  if (dryRun) return;

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  const model = process.env.RISK_RAG_EMBEDDING_MODEL || "gemini-embedding-001";

  if (!supabaseUrl || !serviceKey || !geminiKey) {
    throw new Error(
      "SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and GEMINI_API_KEY are required for rag:seed",
    );
  }

  const db = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: existingRows, error: fetchError } = await db
    .from("risk_knowledge_chunks")
    .select("id, content_hash");
  if (fetchError) {
    throw new Error(
      `Failed to read existing risk_knowledge_chunks (${fetchError.code ?? "UNKNOWN"})`,
    );
  }
  const existingHash = new Map<string, string>(
    (existingRows ?? []).map((row: { id: string; content_hash: string }) => [
      row.id,
      row.content_hash,
    ]),
  );

  const toUpsert = cards.filter(
    (card) => existingHash.get(card.id) !== knowledgeCardHash(card),
  );
  const skipped = cards.length - toUpsert.length;
  if (!toUpsert.length) {
    console.log(
      `All ${cards.length} cards are already up to date (skipped: ${skipped}).`,
    );
    return;
  }

  let inserted = 0;
  let updated = 0;
  for (let i = 0; i < toUpsert.length; i += BATCH_SIZE) {
    const batch = toUpsert.slice(i, i + BATCH_SIZE);
    const texts = batch.map(buildKnowledgeEmbeddingText);
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 30000);
    let vectors: number[][];
    try {
      vectors = await embedTextsBatch(texts, {
        model,
        apiKey: geminiKey,
        taskType: "RETRIEVAL_DOCUMENT",
        outputDimensionality: RAG_EMBEDDING_DIMENSION,
        signal: abort.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    const now = new Date().toISOString();
    const rows = batch.map((card, idx) => ({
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
      example_expressions: card.example_expressions,
      counter_examples: card.counter_examples,
      content_hash: knowledgeCardHash(card),
      embedding: formatPgVector(vectors[idx]),
      status: "active",
      updated_at: now,
    }));

    const { error: upsertError } = await db
      .from("risk_knowledge_chunks")
      .upsert(rows, { onConflict: "id" });
    if (upsertError) {
      throw new Error(
        `Failed to upsert batch at ${i} (${upsertError.code ?? "UNKNOWN"})`,
      );
    }
    for (const card of batch) {
      if (existingHash.has(card.id)) updated++;
      else inserted++;
    }
  }

  console.log(
    `RAG seed completed: inserted=${inserted}, updated=${updated}, skipped=${skipped}, model=${model}`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
