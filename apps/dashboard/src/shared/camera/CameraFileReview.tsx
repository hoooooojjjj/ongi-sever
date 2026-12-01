import { useEffect, useState } from "react";
import { releaseDocumentDetector } from "./documentDetector";
import { CameraShotProcessor, type ShotResult } from "./CameraShotProcessor";
import type { CapturedFramePayload } from "./CameraViewfinder";
import type { CapturedPhoto } from "./types";

export function CameraFileReview({
  frames,
  maxFileBytes,
  onComplete,
  onCancel,
}: {
  frames: CapturedFramePayload[];
  maxFileBytes?: number;
  onComplete: (photos: CapturedPhoto[]) => void;
  onCancel: () => void;
}) {
  useEffect(() => () => releaseDocumentDetector(), []);
  const [index, setIndex] = useState(0);
  const [accepted, setAccepted] = useState<CapturedPhoto[]>([]);
  const [warning, setWarning] = useState<ShotResult | null>(null);
  function accept(photo: CapturedPhoto) {
    const next = [...accepted, photo];
    if (index + 1 === frames.length) onComplete(next);
    else {
      setAccepted(next);
      setIndex(index + 1);
      setWarning(null);
    }
  }
  if (warning)
    return (
      <div
        className="camera-preview-screen camera-processing-screen"
        role="dialog"
        aria-modal="true"
        aria-label="등록 사진 확인"
      >
        <header className="camera-topbar">
          <h2 className="camera-title">등록 사진 확인</h2>
        </header>
        <div className="camera-file-warning-image">
          <img src={warning.photo.src} alt="등록 사진 품질 확인" />
        </div>
        <div className="camera-bottom-sheet">
          <h3>{warning.report.title}</h3>
          <p>{warning.report.description}</p>
          <p>편지 전체와 글씨가 잘 보이는지 확인해 주세요.</p>
          <button
            type="button"
            className="button primary camera-sheet-btn"
            onClick={() => accept(warning.photo)}
          >
            확인했어요 · 이 사진 사용
          </button>
          <button
            type="button"
            className="camera-sheet-link"
            onClick={onCancel}
          >
            등록 취소
          </button>
        </div>
      </div>
    );
  return (
    <CameraShotProcessor
      key={index}
      frame={frames[index]}
      maxFileBytes={maxFileBytes}
      onCancel={onCancel}
      onResult={(result) => {
        if (result.report.passed) accept(result.photo);
        else {
          setWarning(result);
        }
      }}
    />
  );
}
