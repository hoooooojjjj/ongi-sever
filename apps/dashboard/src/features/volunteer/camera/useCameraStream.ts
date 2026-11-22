import { useCallback, useEffect, useRef, useState } from "react";

export type CameraErrorKind =
  | "unsupported"
  | "insecure-context"
  | "permission-denied"
  | "not-found"
  | "unknown";

export interface CameraStreamState {
  status: "initializing" | "ready" | "error";
  errorKind?: CameraErrorKind;
  errorMessage?: string;
  retry: () => void;
}

function classifyCameraError(err: unknown): {
  kind: CameraErrorKind;
  message: string;
} {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return {
      kind: "insecure-context",
      message:
        "카메라는 HTTPS 또는 localhost 환경에서만 사용할 수 있습니다. 아래 버튼으로 파일을 직접 선택해 등록해 주세요.",
    };
  }
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return {
      kind: "permission-denied",
      message:
        "카메라 접근 권한이 차단되어 있습니다. 브라우저 설정에서 카메라 권한을 허용하거나 파일로 등록해 주세요.",
    };
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return {
      kind: "not-found",
      message:
        "사용 가능한 카메라를 찾지 못했습니다. 파일로 등록하기를 이용해 주세요.",
    };
  }
  return {
    kind: "unknown",
    message:
      "카메라를 시작하지 못했습니다. 다시 시도하거나 파일로 등록해 주세요.",
  };
}

/**
 * Manages rear-facing getUserMedia stream lifecycle, safe continuous autofocus,
 * and guaranteed hardware track cleanup on close/unmount.
 */
export function useCameraStream(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  active: boolean,
): CameraStreamState {
  const [status, setStatus] = useState<"initializing" | "ready" | "error">(
    "initializing",
  );
  const [errorKind, setErrorKind] = useState<CameraErrorKind>();
  const [errorMessage, setErrorMessage] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const streamRef = useRef<MediaStream | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, [videoRef]);

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!active) {
      stopStream();
      return;
    }

    let cancelled = false;
    setStatus("initializing");
    setErrorKind(undefined);
    setErrorMessage(undefined);

    async function start() {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        const info = classifyCameraError(new Error("Unsupported"));
        if (!cancelled) {
          setStatus("error");
          setErrorKind(
            typeof window !== "undefined" && !window.isSecureContext
              ? "insecure-context"
              : "unsupported",
          );
          setErrorMessage(
            typeof window !== "undefined" && !window.isSecureContext
              ? info.message
              : "이 브라우저는 내장 카메라 촬영을 지원하지 않습니다. 파일로 등록하기를 이용해 주세요.",
          );
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {
            /* Some browsers resolve play automatically via autoPlay + playsInline */
          });
        }

        // Apply continuous autofocus after stream acquisition for iOS Safari compatibility
        const [videoTrack] = stream.getVideoTracks();
        if (videoTrack && typeof videoTrack.getCapabilities === "function") {
          const capabilities = videoTrack.getCapabilities() as {
            focusMode?: string[];
          };
          if (capabilities.focusMode?.includes("continuous")) {
            await videoTrack
              .applyConstraints({
                advanced: [
                  { focusMode: "continuous" } as MediaTrackConstraintSet,
                ],
              })
              .catch(() => {
                /* Ignore devices that reject advanced focus constraints */
              });
          }
        }

        if (!cancelled) {
          setStatus("ready");
        }
      } catch (err) {
        if (!cancelled) {
          const info = classifyCameraError(err);
          setStatus("error");
          setErrorKind(info.kind);
          setErrorMessage(info.message);
        }
      }
    }

    void start();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [active, attempt, stopStream, videoRef]);

  return { status, errorKind, errorMessage, retry };
}
