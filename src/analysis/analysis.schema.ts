import { SchemaObject } from "@nestjs/swagger/dist/interfaces/open-api-spec.interface";
import { z } from "zod";
import { resultSchemas } from "./analysis.types";
const uuid: SchemaObject = { type: "string", format: "uuid" };
const version: SchemaObject = { type: "integer", minimum: 1 };
export const preRequestSchema: SchemaObject = {
  type: "object",
  additionalProperties: false,
  required: ["ocrJobId", "resultVersion"],
  properties: { ocrJobId: uuid, resultVersion: version },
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
    replyOcrJobId: uuid,
    replyResultVersion: version,
    originalOcrJobId: uuid,
    originalResultVersion: version,
  },
};
function taskSchema(kind: keyof typeof resultSchemas): SchemaObject {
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
