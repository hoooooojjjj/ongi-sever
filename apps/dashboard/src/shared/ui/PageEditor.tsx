import { CameraFileReview } from "../camera/CameraFileReview";
import type { CapturedFramePayload } from "../camera/CameraViewfinder";
import { createId } from "../id";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { Button } from "./Primitives";
export interface EditablePage {
  id: string;
  name: string;
  src: string;
}
export interface PageEditorProps {
  maxPages?: number;
  singleReplacement?: boolean;
  maxFileBytes?: number;
  acceptedTypes?: string[];
  pages: EditablePage[];
  onChange: (pages: EditablePage[]) => void;
  pageLabel?: string;
  header?: ReactNode;
  footer?: ReactNode;
  fileErrorMessage?: string;
  validateAddition?: (pages: EditablePage[]) => string;
  renderActions?: (controls: {
    appendPages: (pages: EditablePage[]) => void;
    reading: boolean;
  }) => ReactNode;
}
export function PageEditor({
  pages,
  onChange,
  pageLabel = "편지",
  header,
  footer,
  fileErrorMessage = "JPG·PNG·WebP 파일만 가능하며 장당 500KB 이하를 사용해 주세요.",
  validateAddition,
  renderActions,
  maxPages = 10,
  singleReplacement = false,
  maxFileBytes = 500000,
  acceptedTypes = ["image/jpeg", "image/png", "image/webp"],
}: PageEditorProps) {
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [reviewFrames, setReviewFrames] = useState<CapturedFramePayload[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const replace = useRef<number | null>(singleReplacement ? 0 : null);
  function add(next: EditablePage[]) {
    setError("");
    const validationError = validateAddition?.(next);
    if (validationError) {
      setError(validationError);
      return;
    }
    const output =
      replace.current === null
        ? [...pages, ...next]
        : pages.map((p, i) => (i === replace.current ? next[0] : p));
    if (output.length > maxPages) {
      setError(`한 통에 최대 ${maxPages}장까지 등록할 수 있습니다.`);
      return;
    }
    replace.current = null;
    onChange(output);
  }
  async function load(files: FileList | null) {
    if (!files?.length) return;
    if (
      (replace.current === null ? pages.length + files.length : pages.length) >
      maxPages
    ) {
      setError(`한 통에 최대 ${maxPages}장까지 등록할 수 있습니다.`);
      return;
    }
    setReading(true);
    setError("");
    try {
      const next = await Promise.all(
        Array.from(files).map(async (f) => {
          if (!acceptedTypes.includes(f.type) || f.size > maxFileBytes)
            throw new Error(fileErrorMessage);
          const src = await new Promise<string>((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result));
            r.onerror = () => reject(new Error("이미지를 읽지 못했습니다."));
            r.readAsDataURL(f);
          });
          const img = new Image();
          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () =>
              reject(new Error("열 수 없는 이미지 파일입니다."));
            img.src = src;
          });
          const canvas = document.createElement("canvas");
          const scale = Math.min(
            1,
            2560 / Math.max(img.naturalWidth, img.naturalHeight),
          );
          canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("이미지를 처리하지 못했습니다.");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          return {
            photo: {
              id: createId(),
              name: f.name.replace(/\.[^.]+$/, "") + ".jpg",
              src: canvas.toDataURL("image/jpeg", 0.9),
            },
            canvas,
            preShotMotion: 0,
            liveQuad: null,
          };
        }),
      );
      setReviewFrames(replace.current === null ? next : next.slice(0, 1));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(false);
      if (input.current) input.current.value = "";
    }
  }
  return (
    <div className="page-editor compact-upload">
      {reviewFrames.length > 0 && (
        <CameraFileReview
          frames={reviewFrames}
          maxFileBytes={maxFileBytes}
          onCancel={() => {
            setReviewFrames([]);
            replace.current = null;
          }}
          onComplete={(photos) => {
            setReviewFrames([]);
            add(photos);
          }}
        />
      )}
      {header}
      <div className="upload-intro">
        <strong>사진 {pages.length}장</strong>
        <span>한 통의 사진을 순서대로 추가해 주세요.</span>
      </div>
      <div className="page-grid">
        {pages.map((p, i) => (
          <div className="page-thumb" key={p.id}>
            <img src={p.src} alt={`${pageLabel} ${i + 1}장 미리보기`} />
            <strong>{i + 1}장</strong>
            <div className="row">
              <Button
                aria-label={`${i + 1}장 앞으로`}
                disabled={i === 0 || reading}
                onClick={() => {
                  const next = [...pages];
                  [next[i - 1], next[i]] = [next[i], next[i - 1]];
                  onChange(next);
                }}
              >
                ←
              </Button>
              <Button
                onClick={() => {
                  replace.current = i;
                  input.current?.click();
                }}
              >
                교체
              </Button>
              <Button
                aria-label={`${i + 1}장 삭제`}
                onClick={() => onChange(pages.filter((x) => x.id !== p.id))}
              >
                삭제
              </Button>
            </div>
          </div>
        ))}
      </div>
      <div className="row wrap">
        <Button
          disabled={reading || reviewFrames.length > 0}
          onClick={() => {
            replace.current = singleReplacement ? 0 : null;
            input.current?.click();
          }}
        >
          {singleReplacement ? "사진 교체" : "＋ 사진 추가"}
        </Button>
        {renderActions?.({
          reading,
          appendPages: (next) => {
            replace.current = null;
            add(next);
          },
        })}
      </div>
      <input
        ref={input}
        type="file"
        accept={acceptedTypes.join(",")}
        multiple={!singleReplacement}
        hidden
        onChange={(e) => {
          void load(e.target.files);
        }}
      />
      {footer ?? <p className="muted">{pages.length}장</p>}
      {reading && <p role="status">이미지를 읽고 있어요…</p>}
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
