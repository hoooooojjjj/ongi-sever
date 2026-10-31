import { SchemaObject } from "@nestjs/swagger/dist/interfaces/open-api-spec.interface";
const nullableString: SchemaObject = { type: "string", nullable: true };
const result: SchemaObject = {
  type: "object",
  nullable: true,
  properties: {
    provider: { type: "string", enum: ["mock", "clova", "clova_gemini"] },
    providerVersion: { type: "string" },
    text: {
      type: "string",
      description:
        "Final transcription; preserves writer spelling and phrasing without summarization",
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
// Reuse the CLOVA result shape without recursively nesting sourceOcr.
result.properties!.sourceOcr = {
  type: "object",
  description:
    "Original CLOVA draft and its polygons; polygons do not align to corrected final text",
  properties: {
    ...result.properties,
    provider: { type: "string", enum: ["clova"] },
  },
};
result.properties!.promptVersion = { type: "string" };
result.properties!.uncertain = {
  type: "array",
  items: {
    type: "object",
    properties: {
      quote: { type: "string" },
      note: { type: "string" },
    },
  },
};
export const jobSchema: SchemaObject = {
  type: "object",
  properties: {
    jobId: { type: "string", format: "uuid" },
    documentId: { type: "string" },
    documentType: { type: "string", enum: ["incoming_letter", "reply_letter"] },
    status: {
      type: "string",
      enum: ["queued", "processing", "completed", "partial_failed", "failed"],
    },
    provider: { type: "string" },
    pipelineVersion: { type: "string" },
    resultVersion: { type: "integer" },
    createdAt: { type: "string", format: "date-time" },
    startedAt: { ...nullableString, format: "date-time" },
    completedAt: { ...nullableString, format: "date-time" },
    expiresAt: { type: "string", format: "date-time" },
    isCompleteTranscript: {
      type: "boolean",
      description:
        "All pages processed successfully; does not guarantee transcription accuracy",
    },
    pages: {
      type: "array",
      items: {
        type: "object",
        properties: {
          pageId: { type: "string", format: "uuid" },
          pageKey: { type: "string" },
          position: { type: "integer", minimum: 0 },
          status: { type: "string", enum: ["pending", "completed", "failed"] },
          quality: { type: "string" },
          warnings: { type: "array", items: { type: "string" } },
          errorCode: nullableString,
        },
      },
    },
  },
};
export const resultSchema: SchemaObject = {
  ...jobSchema,
  properties: {
    ...jobSchema.properties,
    pages: {
      type: "array",
      items: {
        ...((jobSchema.properties!.pages as SchemaObject)
          .items as SchemaObject),
        properties: {
          ...(
            (jobSchema.properties!.pages as SchemaObject).items as SchemaObject
          ).properties,
          result,
          imageInfo: {
            type: "object",
            description:
              "Original/processed dimensions; original EXIF orientation and safe transform without crop/resize",
            additionalProperties: true,
          },
        },
      },
    },
  },
};
