import { useCallback, useState } from "react";
import type { CaptureQualityReport } from "./frameAnalysis";
import type { CapturedPhoto } from "./types";

export type CaptureFlowStep =
  "closed" | "capturing" | "review-issue" | "confirm-next" | "saved-next";

export interface PendingIssuePhoto {
  photo: CapturedPhoto;
  report: CaptureQualityReport;
}

export interface UseCameraCaptureFlowOptions {
  /** Called when the user confirms saving all captured photos for one item. */
  onSave: (photos: CapturedPhoto[]) => void;
  /** Whether to ask "Are there more pages?" after each capture (default: true). */
  askNextPage?: boolean;
  /** Keep flow open after saving an item so user can choose "다른 편지도 찍기" / "편지 보내기". */
  continuousBatch?: boolean;
  /** Optional limit on total photos per item. */
  maxPhotos?: number;
}

/**
 * Domain-independent state controller for the complete capture flow:
 * V-02 -> V-03 (quality warning, 3x failure help) / V-02-1 -> V-02-2 -> V-02-3 -> saved-next (V-02 / V-04).
 */
export function useCameraCaptureFlow({
  onSave,
  askNextPage = true,
  continuousBatch = false,
  maxPhotos = 12,
}: UseCameraCaptureFlowOptions) {
  const [step, setStep] = useState<CaptureFlowStep>("capturing");
  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
  const [pendingIssue, setPendingIssue] = useState<PendingIssuePhoto | null>(
    null,
  );
  const [consecutiveFailures, setConsecutiveFailures] = useState(0);
  const [lastSavedCount, setLastSavedCount] = useState(0);

  const close = useCallback(() => {
    setStep("closed");
    setPhotos([]);
    setPendingIssue(null);
    setConsecutiveFailures(0);
  }, []);

  const acceptPhoto = useCallback(
    (photo: CapturedPhoto) => {
      setConsecutiveFailures(0);
      setPhotos((prev) => {
        const next = [...prev, photo];
        if (askNextPage) {
          setStep("confirm-next");
        }
        return next;
      });
    },
    [askNextPage],
  );

  const rejectPhoto = useCallback(
    (photo: CapturedPhoto, report: CaptureQualityReport) => {
      setConsecutiveFailures((n) => n + 1);
      setPendingIssue({ photo, report });
      setStep("review-issue");
    },
    [],
  );

  const retakeRejected = useCallback(() => {
    setPendingIssue(null);
    setStep("capturing");
  }, []);

  const acceptRejectedPhoto = useCallback(() => {
    if (!pendingIssue) return;
    const { photo } = pendingIssue;
    setPendingIssue(null);
    acceptPhoto(photo);
  }, [acceptPhoto, pendingIssue]);

  const continueNext = useCallback(() => {
    if (photos.length >= maxPhotos) return;
    setStep("capturing");
  }, [maxPhotos, photos.length]);

  const retakeLast = useCallback(() => {
    setPhotos((prev) => prev.slice(0, -1));
    setStep("capturing");
  }, []);

  const complete = useCallback(() => {
    if (photos.length === 0) return;
    const result = photos;
    setLastSavedCount(result.length);
    setPhotos([]);
    setPendingIssue(null);
    setConsecutiveFailures(0);
    onSave(result);
    if (continuousBatch) {
      setStep("saved-next");
    } else {
      setStep("closed");
    }
  }, [continuousBatch, onSave, photos]);

  const startAnotherItem = useCallback(() => {
    setPhotos([]);
    setPendingIssue(null);
    setConsecutiveFailures(0);
    setStep("capturing");
  }, []);

  return {
    step,
    photos,
    pendingIssue,
    consecutiveFailures,
    lastSavedCount,
    close,
    acceptPhoto,
    rejectPhoto,
    retakeRejected,
    acceptRejectedPhoto,
    continueNext,
    retakeLast,
    complete,
    startAnotherItem,
  };
}
