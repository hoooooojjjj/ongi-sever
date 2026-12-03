import { ServiceError } from "../../../platform/common/service-error";
import { RAG_EMBEDDING_DIMENSION } from "./rag.types";

export type EmbeddingTaskType = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

export interface EmbedBatchOptions {
  model: string;
  apiKey: string;
  taskType: EmbeddingTaskType;
  outputDimensionality?: number;
  signal: AbortSignal;
  fetcher?: typeof fetch;
}

function l2Normalize(values: number[]): number[] {
  const norm = Math.sqrt(values.reduce((sum, v) => sum + v * v, 0));
  if (!Number.isFinite(norm) || norm <= 0) return values;
  return values.map((v) => v / norm);
}

/**
 * Calls Gemini `batchEmbedContents` with normalized fixed-dimension vectors
 * so cosine similarity in pgvector behaves consistently across 768d MRL embeddings.
 */
export async function embedTextsBatch(
  texts: readonly string[],
  options: EmbedBatchOptions,
): Promise<number[][]> {
  if (!texts.length) return [];
  const {
    model,
    apiKey,
    taskType,
    outputDimensionality = RAG_EMBEDDING_DIMENSION,
    signal,
    fetcher = fetch,
  } = options;
  const fullModel = model.startsWith("models/") ? model : `models/${model}`;
  let response: Response;
  try {
    response = await fetcher(
      `https://generativelanguage.googleapis.com/v1beta/${fullModel}:batchEmbedContents`,
      {
        method: "POST",
        redirect: "error",
        signal,
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          requests: texts.map((text) => ({
            model: fullModel,
            content: { parts: [{ text }] },
            taskType,
            outputDimensionality,
          })),
        }),
      },
    );
  } catch {
    throw new ServiceError(
      signal.aborted ? "RAG_EMBEDDING_TIMEOUT" : "RAG_EMBEDDING_NETWORK",
    );
  }
  if (!response.ok) {
    throw new ServiceError(
      response.status === 401 || response.status === 403
        ? "RAG_EMBEDDING_AUTH"
        : response.status === 429
          ? "RAG_EMBEDDING_RATE_OR_QUOTA"
          : "RAG_EMBEDDING_PROVIDER_ERROR",
    );
  }
  let data: { embeddings?: Array<{ values?: unknown }> };
  try {
    data = (await response.json()) as {
      embeddings?: Array<{ values?: unknown }>;
    };
  } catch {
    throw new ServiceError("RAG_EMBEDDING_INVALID_OUTPUT");
  }
  if (signal.aborted) throw new ServiceError("RAG_EMBEDDING_TIMEOUT");
  if (
    !Array.isArray(data.embeddings) ||
    data.embeddings.length !== texts.length
  ) {
    throw new ServiceError("RAG_EMBEDDING_INVALID_OUTPUT");
  }
  return data.embeddings.map((entry) => {
    const raw = entry?.values;
    if (
      !Array.isArray(raw) ||
      raw.length !== outputDimensionality ||
      raw.some((v) => typeof v !== "number" || !Number.isFinite(v))
    ) {
      throw new ServiceError("RAG_EMBEDDING_INVALID_OUTPUT");
    }
    return l2Normalize(raw as number[]);
  });
}
