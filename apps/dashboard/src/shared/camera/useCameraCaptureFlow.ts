import { useCallback, useState } from "react";
import type { CapturedPhoto } from "./types";

export type CaptureFlowStep = "closed" | "capturing" | "confirm-next";

export interface UseCameraCaptureFlowOptions {
  /** Called when the user confirms saving all captured photos. */
  onSave: (photos: CapturedPhoto[]) => void;
  /** Whether to ask "Are there more pages?" after each capture (default: true). */
  askNextPage?: boolean;
  /** Optional limit on total photos per capture session. */
  maxPhotos?: number;
}

/**
 * Domain-independent state controller for:
 * button click -> camera viewfinder -> "more pages?" confirmation -> save photos.
 */
export function useCameraCaptureFlow({
  onSave,
  askNextPage = true,
  maxPhotos = 12,
}: UseCameraCaptureFlowOptions) {
  const [step, setStep] = useState<CaptureFlowStep>("closed");
  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);

  const open = useCallback((initialPhotos: CapturedPhoto[] = []) => {
    setPhotos(initialPhotos);
    setStep("capturing");
  }, []);

  const close = useCallback(() => {
    setStep("closed");
    setPhotos([]);
  }, []);

  const handleCapture = useCallback(
    (photo: CapturedPhoto) => {
      setPhotos((prev) => {
        const next = [...prev, photo];
        if (askNextPage && next.length < maxPhotos) {
          setStep("confirm-next");
        }
        return next;
      });
    },
    [askNextPage, maxPhotos],
  );

  const continueNext = useCallback(() => {
    setStep("capturing");
  }, []);

  const retakeLast = useCallback(() => {
    setPhotos((prev) => prev.slice(0, -1));
    setStep("capturing");
  }, []);

  const complete = useCallback(() => {
    if (photos.length === 0) return;
    const result = photos;
    setStep("closed");
    setPhotos([]);
    onSave(result);
  }, [onSave, photos]);

  return {
    step,
    isOpen: step !== "closed",
    photos,
    open,
    close,
    handleCapture,
    continueNext,
    retakeLast,
    complete,
  };
}
