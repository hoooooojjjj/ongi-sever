export interface Region {
  id: string;
  text: string;
  confidence: number | null;
  vertices: { x: number; y: number }[];
  lineBreak: boolean;
  needsReview: boolean;
}
export interface OcrResult {
  text: string;
  regions: Region[];
  provider: "mock" | "clova" | "clova_gemini";
  providerVersion: string;
  promptVersion?: string;
  keywords?: string[];
  senderAddress?: string | null;
  senderPostalCode?: string | null;
  uncertain?: { quote: string; note: string }[];
  sourceOcr?: Pick<
    OcrResult,
    | "provider"
    | "providerVersion"
    | "text"
    | "regions"
    | "quality"
    | "warnings"
    | "coordinateSpace"
  >;
  quality:
    "unverified" | "needs_review" | "no_text_detected" | "recapture_required";
  warnings: string[];
  coordinateSpace: "processed_image_pixels";
}
export interface ImageInfo {
  original: {
    width: number;
    height: number;
    orientation: number;
    format: string;
  };
  processed: { width: number; height: number; format: "png" };
  transform: {
    operation: "exif_auto_orient";
    exifOrientation: number;
    resize: false;
    crop: false;
  };
  warnings: string[];
}
export interface OcrProvider {
  recognize(image: Buffer, pageId: string): Promise<OcrResult>;
}
