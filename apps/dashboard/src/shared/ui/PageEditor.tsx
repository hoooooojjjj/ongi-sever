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
  maxPages = 12,
  maxFileBytes = 500000,
  acceptedTypes = ["image/jpeg", "image/png", "image/webp"],
}: PageEditorProps) {
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const replace = useRef<number | null>(null);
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
          await new Promise<void>((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve();
            img.onerror = () =>
              reject(new Error("열 수 없는 이미지 파일입니다."));
            img.src = src;
          });
          return { id: crypto.randomUUID(), name: f.name, src };
        }),
      );
      add(next);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(false);
      if (input.current) input.current.value = "";
    }
  }
  return (
    <div className="page-editor compact-upload">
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
          disabled={reading}
          onClick={() => {
            replace.current = null;
            input.current?.click();
          }}
        >
          ＋ 사진 추가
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
        multiple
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
