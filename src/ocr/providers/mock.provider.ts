import { OcrProvider, OcrResult } from "../ocr.types";
export class MockOcrProvider implements OcrProvider {
  async recognize(_image: Buffer, pageId: string): Promise<OcrResult> {
    return {
      provider: "mock",
      providerVersion: "synthetic-v1",
      text: "[MOCK] 합성 테스트 문장입니다.",
      regions: [
        {
          id: pageId + ":r1",
          text: "[MOCK] 합성 테스트 문장입니다.",
          confidence: null,
          vertices: [],
          lineBreak: true,
          needsReview: true,
        },
      ],
      quality: "needs_review",
      warnings: ["MOCK_NOT_TRANSCRIPTION"],
      coordinateSpace: "processed_image_pixels",
    };
  }
}
