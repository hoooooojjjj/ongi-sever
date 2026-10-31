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
export interface Page {
  id: string;
  job_id: string;
  page_key: string;
  position: number;
  original_path: string;
  processed_path: string;
  image_info: ImageInfo;
  status: "pending" | "completed" | "failed";
  result: OcrResult | null;
  error_code: string | null;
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
export interface Job {
  id: string;
  principal: string;
  request_hash: string;
  document_id: string;
  document_type: string;
  provider: string;
  pipeline_version: string;
  result_version: number;
  status: string;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  expires_at: string;
  uploaded_at: string | null;
  lease_token: string;
  attempts: number;
  deleting: boolean;
}
export class ServiceError extends Error {
  constructor(
    public code: string,
    public retryable = false,
  ) {
    super(code);
  }
}
export interface OcrProvider {
  recognize(image: Buffer, pageId: string): Promise<OcrResult>;
}
export interface Repository {
  reserve(
    job: Record<string, unknown>,
    pages: Partial<Page>[],
  ): Promise<{
    id: string;
    fresh: boolean;
    request_hash: string;
    uploaded: boolean;
    deleting: boolean;
  }>;
  uploaded(id: string, token: string): Promise<boolean>;
  get(id: string, principal?: string): Promise<Job | null>;
  pages(id: string): Promise<Page[]>;
  claim(): Promise<Job | null>;
  renew(job: Job): Promise<boolean>;
  save(
    job: Job,
    page: Page,
    result: OcrResult | null,
    error: string | null,
    retry: boolean,
  ): Promise<boolean>;
  finish(job: Job): Promise<boolean>;
  ready(): Promise<void>;
  cleanupCandidates(): Promise<Job[]>;
  deleteJob(id: string): Promise<void>;
}
export interface Storage {
  upload(path: string, body: Buffer, type: string): Promise<void>;
  download(path: string): Promise<Buffer>;
  remove(paths: string[]): Promise<void>;
  ready(): Promise<void>;
}
export const REPOSITORY = Symbol("REPOSITORY"),
  STORAGE = Symbol("STORAGE"),
  CONFIG = Symbol("CONFIG"),
  PROVIDER = Symbol("PROVIDER");
