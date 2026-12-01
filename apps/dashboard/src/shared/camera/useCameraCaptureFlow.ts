import { useReducer, useRef } from "react";
import type { CaptureQualityReport } from "./frameAnalysis";
import type { CapturedPhoto } from "./types";

export type CaptureFlowStep =
  "closed" | "capturing" | "review-issue" | "confirm-next" | "saved-next";
export interface PendingIssuePhoto {
  photo: CapturedPhoto;
  report: CaptureQualityReport;
}
export interface UseCameraCaptureFlowOptions {
  onSave: (photos: CapturedPhoto[]) => void;
  askNextPage?: boolean;
  continuousBatch?: boolean;
  maxPhotos?: number;
}
export interface CaptureFlowState {
  step: CaptureFlowStep;
  photos: CapturedPhoto[];
  pendingIssue: PendingIssuePhoto | null;
  consecutiveFailures: number;
  lastSavedCount: number;
}
export const initialCaptureState: CaptureFlowState = {
  step: "capturing",
  photos: [],
  pendingIssue: null,
  consecutiveFailures: 0,
  lastSavedCount: 0,
};
export type CaptureAction =
  | {
      type: "accept";
      photo: CapturedPhoto;
      limit: number;
      ask: boolean;
      replace?: boolean;
    }
  | {
      type: "reject";
      photo: CapturedPhoto;
      report: CaptureQualityReport;
      replace?: boolean;
    }
  | { type: "retake"; removeLast?: boolean }
  | { type: "continue"; limit: number }
  | { type: "complete"; continuous: boolean }
  | { type: "close" | "another" };
export function captureFlowReducer(
  state: CaptureFlowState,
  action: CaptureAction,
): CaptureFlowState {
  switch (action.type) {
    case "accept": {
      if (state.step === "closed") return state;
      if (!action.replace && state.photos.length >= action.limit) return state;
      const photos = action.replace
        ? [...state.photos.slice(0, -1), action.photo]
        : [...state.photos, action.photo];
      return {
        ...state,
        photos,
        pendingIssue: null,
        consecutiveFailures: 0,
        step: action.ask ? "confirm-next" : "capturing",
      };
    }
    case "reject":
      return {
        ...state,
        photos: action.replace ? state.photos.slice(0, -1) : state.photos,
        pendingIssue: { photo: action.photo, report: action.report },
        consecutiveFailures: state.consecutiveFailures + 1,
        step: "review-issue",
      };
    case "retake":
      return {
        ...state,
        pendingIssue: null,
        photos: action.removeLast ? state.photos.slice(0, -1) : state.photos,
        step: "capturing",
      };
    case "continue":
      return state.photos.length < action.limit
        ? { ...state, step: "capturing" }
        : state;
    case "complete":
      return state.photos.length
        ? {
            ...initialCaptureState,
            lastSavedCount: state.photos.length,
            step: action.continuous ? "saved-next" : "closed",
          }
        : state;
    case "close":
      return { ...initialCaptureState, step: "closed" };
    case "another":
      return { ...initialCaptureState };
  }
}
export function useCameraCaptureFlow({
  onSave,
  askNextPage = true,
  continuousBatch = false,
  maxPhotos = 10,
}: UseCameraCaptureFlowOptions) {
  const [state, dispatch] = useReducer(captureFlowReducer, initialCaptureState);
  const committed = useRef("");
  return {
    ...state,
    close: () => dispatch({ type: "close" }),
    acceptPhoto: (photo: CapturedPhoto, replace = false) =>
      dispatch({
        type: "accept",
        photo,
        replace,
        limit: maxPhotos,
        ask: askNextPage,
      }),
    rejectPhoto: (
      photo: CapturedPhoto,
      report: CaptureQualityReport,
      replace = false,
    ) => dispatch({ type: "reject", photo, report, replace }),
    retakeRejected: () => dispatch({ type: "retake" }),
    acceptRejectedPhoto: () => {
      if (state.pendingIssue)
        dispatch({
          type: "accept",
          photo: state.pendingIssue.photo,
          limit: maxPhotos,
          ask: askNextPage,
        });
    },
    continueNext: () => dispatch({ type: "continue", limit: maxPhotos }),
    retakeLast: () => dispatch({ type: "retake", removeLast: true }),
    complete: () => {
      const key = state.photos.map((p) => p.id).join("/");
      if (!key || committed.current === key) return;
      committed.current = key;
      onSave(state.photos);
      dispatch({ type: "complete", continuous: continuousBatch });
    },
    startAnotherItem: () => {
      committed.current = "";
      dispatch({ type: "another" });
    },
  };
}
