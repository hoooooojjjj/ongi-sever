import { SchemaObject } from "@nestjs/swagger/dist/interfaces/open-api-spec.interface";
import { z } from "zod";
import { resultSchemas } from "./analysis.types";
const uuid: SchemaObject = { type: "string", format: "uuid" };
const version: SchemaObject = {
  type: "integer",
  minimum: 1,
  example: 1,
  description: "OCR 결과 조회의 resultVersion",
};
export const preRequestSchema: SchemaObject = {
  type: "object",
  additionalProperties: false,
  required: ["ocrJobId", "resultVersion"],
  properties: {
    ocrJobId: {
      ...uuid,
      example: "11111111-1111-4111-8111-111111111111",
      description:
        "완료된 incoming_letter OCR 작업의 jobId. 단일 테스트 requestId는 사용할 수 없습니다.",
    },
    resultVersion: version,
  },
};
export const postRequestSchema: SchemaObject = {
  type: "object",
  additionalProperties: false,
  required: [
    "replyOcrJobId",
    "replyResultVersion",
    "originalOcrJobId",
    "originalResultVersion",
  ],
  properties: {
    replyOcrJobId: {
      ...uuid,
      example: "22222222-2222-4222-8222-222222222222",
      description: "완료된 reply_letter OCR 작업의 jobId",
    },
    replyResultVersion: version,
    originalOcrJobId: {
      ...uuid,
      example: "11111111-1111-4111-8111-111111111111",
      description: "원 사연의 incoming_letter OCR 작업 jobId",
    },
    originalResultVersion: version,
  },
};
export function taskSchema(kind: keyof typeof resultSchemas): SchemaObject {
  // OpenAPI 3.0 uses nullable rather than the JSON Schema null type.
  const convert = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(convert);
    if (!value || typeof value !== "object") return value;
    const obj = value as Record<string, unknown>;
    if (obj.type === "null")
      return {
        type: "number",
        nullable: true,
        enum: [null],
        description: "No calibrated probability is currently available",
      };
    return Object.fromEntries(
      Object.entries(obj)
        .filter(([key]) => key !== "$schema")
        .map(([key, v]) => [key, convert(v)]),
    );
  };
  return {
    type: "object",
    properties: {
      status: {
        type: "string",
        enum: ["queued", "running", "completed", "failed", "blocked"],
      },
      result: {
        ...(convert(z.toJSONSchema(resultSchemas[kind])) as SchemaObject),
        nullable: true,
      },
      reasonCode: { type: "string", nullable: true },
      errorCode: { type: "string", nullable: true },
      attempts: { type: "integer", minimum: 0 },
      analyzer: { type: "object", nullable: true, additionalProperties: true },
      startedAt: { type: "string", format: "date-time", nullable: true },
      completedAt: { type: "string", format: "date-time", nullable: true },
    },
  };
}
export const analysisJobSchema: SchemaObject = {
  type: "object",
  properties: {
    analysisJobId: uuid,
    reused: { type: "boolean" },
    mode: { type: "string", enum: ["pre_reply", "post_reply"] },
    status: {
      type: "string",
      enum: [
        "queued",
        "running",
        "completed",
        "partial_completed",
        "blocked",
        "failed",
      ],
    },
    isCurrent: { type: "boolean" },
    createdAt: { type: "string", format: "date-time" },
    expiresAt: { type: "string", format: "date-time" },
    inputs: {
      type: "array",
      items: {
        type: "object",
        properties: {
          role: { type: "string", enum: ["incoming", "reply"] },
          ocrJobId: uuid,
          resultVersion: version,
          contentHash: { type: "string" },
        },
      },
    },
    analyses: {
      type: "object",
      properties: {
        risk: taskSchema("risk"),
        replyNecessity: taskSchema("replyNecessity"),
        rewrite: taskSchema("rewrite"),
      },
    },
  },
};

// Synthetic examples only; no real transcript, credential or operational AI judgment.
export function blockedExample(
  mode: "pre_reply" | "post_reply",
  includeReused = true,
) {
  const task = {
    status: "blocked",
    result: null,
    reasonCode: "GUIDELINE_NOT_CONFIGURED",
    errorCode: null,
    attempts: 0,
    analyzer: null,
    startedAt: null,
    completedAt: "2026-11-02T00:00:00.000Z",
  };
  return {
    analysisJobId: "33333333-3333-4333-8333-333333333333",
    ...(includeReused ? { reused: false } : {}),
    mode,
    status: "blocked",
    isCurrent: true,
    createdAt: "2026-11-02T00:00:00.000Z",
    expiresAt: "2026-11-09T00:00:00.000Z",
    inputs: [
      {
        role: "incoming",
        ocrJobId: "11111111-1111-4111-8111-111111111111",
        resultVersion: 1,
        contentHash: "0".repeat(64),
      },
      ...(mode === "post_reply"
        ? [
            {
              role: "reply",
              ocrJobId: "22222222-2222-4222-8222-222222222222",
              resultVersion: 1,
              contentHash: "0".repeat(64),
            },
          ]
        : []),
    ],
    analyses:
      mode === "pre_reply"
        ? { risk: task, replyNecessity: task }
        : { rewrite: task },
  };
}
