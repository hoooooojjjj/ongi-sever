/** Domain-independent types for shared web camera capture components. */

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
