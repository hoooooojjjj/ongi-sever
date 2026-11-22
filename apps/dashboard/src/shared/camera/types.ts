/** Domain-independent types for shared web camera capture components. */

import type {
  CaptureQualityThresholds,
  FrameAnalysisThresholds,
} from "./frameAnalysis";
import type { QuadValidationOptions } from "./quadValidation";

export interface CapturedPhoto {
  id: string;
  name: string;
  src: string;
}

export type CameraErrorKind =
  | "unsupported"
  | "insecure-context"
  | "permission-denied"
  | "not-found"
  | "unknown";

/**
 * Server-tunable camera quality thresholds.
 * Can be injected from backend configuration based on OCR success rates.
 */
export interface CameraQualityConfig {
  live?: FrameAnalysisThresholds;
  capture?: CaptureQualityThresholds;
  quad?: QuadValidationOptions;
}
