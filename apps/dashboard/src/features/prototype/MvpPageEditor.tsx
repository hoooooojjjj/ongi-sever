import { useState } from "react";
import type { Page } from "./model";
import { Button } from "../../shared/ui/Primitives";
/** MVP temporary text input; remove the text branch when image-only submission is ready. */
export function MvpPageEditor({
  pages,
  onChange,
}: {
  pages: Page[];
  onChange: (pages: Page[]) => void;
}) {
  const temporary =
    pages.length === 1 && pages[0].src.startsWith("data:text/plain");
  const [error, setError] = useState("");
  return (
    <section>
      <p>
        여러 사진을 한 통으로 묶습니다. JPEG/PNG · 기본 최대 10장 · 장당 10MiB.
        카메라 기능은 준비 중입니다. 미제출 초안은 이 화면 메모리에만 있으며
        새로고침하면 사라집니다.
      </p>
      <input
        aria-label="편지 사진 선택"
        type="file"
        accept="image/jpeg,image/png"
        multiple
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []);
          try {
            if (
              files.some(
                (f) =>
                  !["image/jpeg", "image/png"].includes(f.type) ||
                  f.size > 10485760,
              )
            )
              throw new Error(
                "JPEG/PNG · 장당 10MiB 이하 사진을 선택해 주세요.",
              );
            if ((temporary ? 0 : pages.length) + files.length > 10)
              throw new Error("기본 최대 10장입니다.");
            const added = await Promise.all(
              files.map(
                (file) =>
                  new Promise<Page>((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = () =>
                      resolve({
                        id: crypto.randomUUID(),
                        name: file.name,
                        src: String(reader.result),
                      });
                    reader.onerror = () =>
                      reject(new Error("사진을 읽지 못했습니다."));
                    reader.readAsDataURL(file);
                  }),
              ),
            );
            onChange([...(temporary ? [] : pages), ...added]);
            setError("");
          } catch (error) {
            setError(error instanceof Error ? error.message : "사진 오류");
          }
          e.target.value = "";
        }}
      />
      {!temporary &&
        pages.map((p, index) => (
          <div key={p.id}>
            <span>
              {index + 1}. {p.name}
            </span>
            <Button
              onClick={() => onChange(pages.filter((x) => x.id !== p.id))}
            >
              삭제
            </Button>
            {index > 0 && (
              <Button
                onClick={() => {
                  const next = [...pages];
                  [next[index - 1], next[index]] = [
                    next[index],
                    next[index - 1],
                  ];
                  onChange(next);
                }}
              >
                앞으로
              </Button>
            )}
          </div>
        ))}
      <label>
        임시 테스트용 텍스트 입력 (사진 대신 사용)
        <textarea
          aria-label="임시 테스트용 텍스트"
          maxLength={20000}
          value={
            temporary
              ? decodeURIComponent(pages[0].src.split(",").slice(1).join(","))
              : ""
          }
          onChange={(e) =>
            onChange(
              e.target.value
                ? [
                    {
                      id: pages[0]?.id ?? crypto.randomUUID(),
                      name: "임시 텍스트 입력",
                      src:
                        "data:text/plain;charset=utf-8," +
                        encodeURIComponent(e.target.value),
                    },
                  ]
                : [],
            )
          }
        />
      </label>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
