import { z } from "zod";
import { ragReferenceSchema } from "../rag/rag.types";
export const ANALYSIS_REPOSITORY = Symbol("ANALYSIS_REPOSITORY");
export const ANALYZERS = Symbol("ANALYZERS");
export const kinds = ["risk", "replyNecessity", "rewrite"] as const;
export type AnalysisKind = (typeof kinds)[number];
export type AnalysisMode = "pre_reply" | "post_reply";
export type TaskStatus =
  "queued" | "running" | "completed" | "failed" | "blocked";
export interface InputRef {
  role: "incoming" | "reply";
  ocrJobId: string;
  resultVersion: number;
  contentHash: string;
}
export interface Transcript {
  ref: InputRef;
  pages: {
    pageId: string;
    position: number;
    text: string;
    quality: string;
    warnings: string[];
    uncertain: { quote: string; note: string }[];
  }[];
}
export interface AnalyzerSpec {
  analyzerVersion: string;
  guidelineVersion: string;
  guidelineHash: string;
  promptVersion: string;
  model: string | null;
  clauseIds: string[];
}
export interface AnalysisJob {
  id: string;
  principal: string;
  mode: AnalysisMode;
  request_hash: string;
  inputs: InputRef[];
  created_at: string;
  expires_at: string;
}
export interface AnalysisTask {
  job_id: string;
  kind: AnalysisKind;
  status: TaskStatus;
  spec: AnalyzerSpec | null;
  result: AnalysisResult | null;
  reason_code: string | null;
  error_code: string | null;
  attempts: number;
  lease_token: string | null;
  lease_until: string | null;
  available_at: string;
  started_at: string | null;
  completed_at: string | null;
}
const evidence = z
  .object({
    source: z.enum(["incoming", "reply"]),
    pageId: z.uuid(),
    start: z.number().int().min(0),
    end: z.number().int().positive(),
    quote: z.string().min(1).max(2000),
    guidelineClauseId: z.string().min(1).max(128),
    reason: z.string().trim().min(1).max(200).optional(),
    referenceId: z.string().trim().min(1).max(120).optional(),
    referenceSummary: z.string().trim().min(1).max(260).optional(),
  })
  .strict();
const common = {
  summary: z.string().max(2000),
  confidence: z.number().int().min(0).max(100).nullable().default(null),
  evidence: z.array(evidence).max(100),
};
export const riskTierSchema = z.enum([
  "immediate_crisis",
  "mental_health_review",
  "none",
]);
export type RiskTier = z.infer<typeof riskTierSchema>;

export const riskChecklistItemStatusSchema = z.enum([
  "detected",
  "unclear",
  "none",
]);
export const riskProtectiveFactorStatusSchema = z.enum([
  "present",
  "limited",
  "none",
]);
export const riskChecklistSchema = z
  .object({
    suicidalThought: riskChecklistItemStatusSchema,
    suicidalIntent: riskChecklistItemStatusSchema,
    specificPlan: riskChecklistItemStatusSchema,
    pastHistory: riskChecklistItemStatusSchema,
    depressionHopelessness: riskChecklistItemStatusSchema,
    socialIsolation: riskChecklistItemStatusSchema,
    mentalHealthProblem: riskChecklistItemStatusSchema,
    protectiveFactors: riskProtectiveFactorStatusSchema,
    harmToOthers: riskChecklistItemStatusSchema,
  })
  .strict();
export type RiskChecklist = z.infer<typeof riskChecklistSchema>;

export const resultSchemas = {
  risk: z
    .object({
      ...common,
      recommendation: z.enum([
        "priority_review",
        "no_signal_detected",
        "undetermined",
      ]),
      riskTier: riskTierSchema.optional(),
      checklist: riskChecklistSchema.optional(),
      ragReferences: z.array(ragReferenceSchema).max(10).optional(),
    })
    .strict(),
  replyNecessity: z
    .object({
      ...common,
      recommendation: z.enum([
        "reply_needed",
        "possibly_not_needed",
        "undetermined",
      ]),
    })
    .strict(),
  rewrite: z
    .object({
      ...common,
      recommendation: z.enum([
        "rewrite_review",
        "pass_suggested",
        "undetermined",
      ]),
      checks: z
        .array(
          z
            .object({
              criterionId: z.string().min(1).max(128),
              explanation: z.string().min(1).max(1000).optional(),
              status: z.enum([
                "met",
                "needs_revision",
                "unknown",
                "not_applicable",
              ]),
              evidence: z.array(evidence).max(100),
            })
            .strict(),
        )
        .min(1)
        .max(200),
    })
    .strict(),
};
export type AnalysisResult = z.infer<(typeof resultSchemas)[AnalysisKind]>;
export interface Analyzer {
  definition: {
    analyzerVersion: string;
    guidelineVersion: string;
    promptVersion: string;
    model: string | null;
    clauses: { id: string; text: string }[];
  };
  analyze(
    input: { kind: AnalysisKind; transcripts: Transcript[] },
    signal: AbortSignal,
  ): Promise<unknown>;
}
export type AnalyzerRegistry = Partial<Record<AnalysisKind, Analyzer>>;
export interface AnalysisRepository {
  ready(): Promise<void>;
  reserve(
    principal: string,
    mode: AnalysisMode,
    hash: string,
    inputs: InputRef[],
    tasks: { kind: AnalysisKind; spec: AnalyzerSpec | null }[],
  ): Promise<{ id: string; reused: boolean; errorCode?: string }>;
  get(id: string, principal?: string): Promise<AnalysisJob | null>;
  tasks(id: string): Promise<AnalysisTask[]>;
  claim(
    limit: number,
    leaseSeconds: number,
    maxAttempts: number,
  ): Promise<AnalysisTask[]>;
  renew(task: AnalysisTask, leaseSeconds: number): Promise<boolean>;
  save(
    task: AnalysisTask,
    status: "completed" | "failed" | "blocked",
    result: AnalysisResult | null,
    code: string | null,
    retry: boolean,
    delaySeconds: number,
    maxAttempts: number,
  ): Promise<boolean>;
}
