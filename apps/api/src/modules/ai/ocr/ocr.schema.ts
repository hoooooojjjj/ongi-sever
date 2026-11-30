import { SchemaObject } from "@nestjs/swagger/dist/interfaces/open-api-spec.interface";
const draftSchema: SchemaObject = {
  type: "object",
  properties: {
    provider: { type: "string", enum: ["clova"] },
    providerVersion: { type: "string" },
    text: {
      type: "string",
      description: "Original CLOVA transcription",
    },
    coordinateSpace: { type: "string", enum: ["processed_image_pixels"] },
    quality: {
      type: "string",
      enum: [
        "unverified",
        "needs_review",
        "no_text_detected",
        "recapture_required",
      ],
    },
    warnings: { type: "array", items: { type: "string" } },
    regions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          text: { type: "string" },
          confidence: {
            type: "number",
            nullable: true,
            minimum: 0,
            maximum: 1,
            description: "Provider score; not calibrated accuracy",
          },
          lineBreak: { type: "boolean" },
          needsReview: { type: "boolean" },
          vertices: {
            type: "array",
            items: {
              type: "object",
              properties: { x: { type: "number" }, y: { type: "number" } },
            },
          },
        },
      },
    },
  },
};
const uncertainSchema: SchemaObject = {
  type: "array",
  items: {
    type: "object",
    required: ["quote", "note"],
    properties: {
      quote: { type: "string" },
      note: { type: "string" },
    },
  },
};
export const ocrResultSchema: SchemaObject = {
  type: "object",
  nullable: true,
  properties: {
    ...draftSchema.properties,
    provider: { type: "string", enum: ["mock", "clova", "clova_gemini"] },
    text: {
      type: "string",
      description:
        "Final transcription preserving writer spelling and phrasing",
    },
    sourceOcr: {
      ...draftSchema,
      description:
        "Original CLOVA draft; its polygons do not align to final text",
    },
    promptVersion: { type: "string" },
    keywords: {
      type: "array",
      items: { type: "string" },
      maxItems: 5,
      description: "AI가 추출한 주제 키워드 (최대 5개)",
    },
    senderAddress: {
      type: "string",
      nullable: true,
      description: "AI가 추출한 회신 주소 본문 (우편번호 제외)",
    },
    senderPostalCode: {
      type: "string",
      nullable: true,
      description: "AI가 추출한 회신 우편번호 숫자",
    },
    uncertain: uncertainSchema,
  },
};
export const recognitionSchema: SchemaObject = {
  type: "object",
  required: [
    "requestId",
    "text",
    "provider",
    "providerVersion",
    "quality",
    "warnings",
    "uncertain",
    "imageInfo",
  ],
  properties: {
    requestId: { type: "string", format: "uuid" },
    ...Object.fromEntries(
      [
        "text",
        "provider",
        "providerVersion",
        "promptVersion",
        "keywords",
        "senderAddress",
        "senderPostalCode",
        "quality",
        "warnings",
        "uncertain",
      ].map((key) => [key, ocrResultSchema.properties![key]]),
    ),
    imageInfo: {
      type: "object",
      description:
        "Original/processed dimensions, orientation and quality warnings",
      additionalProperties: true,
    },
  },
};
