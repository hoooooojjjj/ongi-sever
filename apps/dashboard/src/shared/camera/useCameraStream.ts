import { useCallback, useEffect, useRef, useState } from "react";
import type { CameraErrorKind } from "./types";

export interface CameraStreamState {
  status: "initializing" | "ready" | "error";
  errorKind?: CameraErrorKind;
  errorMessage?: string;
  retry: () => void;
}
export function classifyCameraError(err: unknown): {
  kind: CameraErrorKind;
  message: string;
} {
  if (typeof window !== "undefined" && !window.isSecureContext)
    return {
      kind: "insecure-context",
      message:
        "카메라는 HTTPS 또는 localhost에서 사용할 수 있어요. 파일로 등록하기를 이용해 주세요.",
    };
  const name = err instanceof DOMException ? err.name : "";
  if (["NotAllowedError", "PermissionDeniedError"].includes(name))
    return {
      kind: "permission-denied",
      message:
        "카메라 권한이 차단됐어요. 브라우저에서 권한을 허용하거나 파일로 등록해 주세요.",
    };
  if (["NotFoundError", "DevicesNotFoundError"].includes(name))
    return {
      kind: "not-found",
      message: "사용 가능한 카메라가 없어요. 파일로 등록하기를 이용해 주세요.",
    };
  return {
    kind: "unknown",
    message: "카메라 재생이 중단됐어요. 다시 시도하거나 파일로 등록해 주세요.",
  };
}
export function useCameraStream(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  active: boolean,
): CameraStreamState {
  const [status, setStatus] =
    useState<CameraStreamState["status"]>("initializing");
  const [errorKind, setErrorKind] = useState<CameraErrorKind>();
  const [errorMessage, setErrorMessage] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [visible, setVisible] = useState(
    () => typeof document === "undefined" || !document.hidden,
  );
  const streamRef = useRef<MediaStream | null>(null);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  useEffect(() => {
    const onVisibility = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);
  useEffect(() => {
    if (!active || !visible) {
      setStatus("initializing");
      return;
    }
    let cancelled = false;
    let acquired: MediaStream | undefined;
    let muteTimer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      acquired?.getTracks().forEach((track) => track.stop());
      if (streamRef.current === acquired) {
        streamRef.current = null;
        if (videoRef.current) videoRef.current.srcObject = null;
      }
    };
    const fail = (err: unknown) => {
      clearTimeout(muteTimer);
      stop();
      if (cancelled) return;
      const info = classifyCameraError(err);
      setStatus("error");
      setErrorKind(info.kind);
      setErrorMessage(info.message);
    };
    setStatus("initializing");
    setErrorKind(undefined);
    setErrorMessage(undefined);
    void (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        const insecure = !window.isSecureContext;
        setStatus("error");
        setErrorKind(insecure ? "insecure-context" : "unsupported");
        setErrorMessage(
          insecure
            ? classifyCameraError(null).message
            : "이 브라우저는 카메라를 지원하지 않아요. 파일로 등록해 주세요.",
        );
        return;
      }
      try {
        acquired = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 2560 },
            height: { ideal: 1920 },
          },
          audio: false,
        });
        if (cancelled) {
          stop();
          return;
        }
        streamRef.current = acquired;
        const video = videoRef.current;
        if (!video) throw new Error("VIDEO_UNAVAILABLE");
        video.srcObject = acquired;
        await video.play();
        if (cancelled) {
          stop();
          return;
        }
        const [track] = acquired.getVideoTracks();
        track?.addEventListener("ended", () => fail(new Error("TRACK_ENDED")));
        track?.addEventListener("mute", () => {
          muteTimer = setTimeout(() => fail(new Error("TRACK_MUTED")), 3000);
        });
        track?.addEventListener("unmute", () => clearTimeout(muteTimer));
        // Camera playback is sufficient for the shutter. Some mobile focus promises
        // are slow or never settle, so optional focus must not gate readiness.
        if (!cancelled) setStatus("ready");
        // Focus support is optional and must not turn a usable camera into an error.
        try {
          const capabilities = track?.getCapabilities?.() as
            { focusMode?: string[] } | undefined;
          if (capabilities?.focusMode?.includes("continuous"))
            void track
              .applyConstraints({
                advanced: [
                  { focusMode: "continuous" } as MediaTrackConstraintSet,
                ],
              })
              .catch(() => {});
        } catch {
          /* Optional focus constraint. */
        }
      } catch (err) {
        fail(err);
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(muteTimer);
      stop();
    };
  }, [active, visible, attempt, videoRef]);
  return { status, errorKind, errorMessage, retry };
}
