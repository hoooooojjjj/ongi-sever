import { useCaptureLimits } from "../../shared/camera/useCaptureLimits";
import { createId } from "../../shared/id";
import type { Page } from "./model";
import { PageEditor } from "../../shared/ui/PageEditor";
import { Button, Field } from "../../shared/ui/Primitives";
export function MvpPageEditor({
  pages,
  onChange,
  singleReplacement = false,
}: {
  pages: Page[];
  onChange: (pages: Page[]) => void;
  singleReplacement?: boolean;
}) {
  const limits = useCaptureLimits(true);
  const temporary =
    pages.length === 1 && pages[0].src.startsWith("data:text/plain");
  const hasPhotos = pages.length > 0 && !temporary;
  return (
    <>
      {temporary ? (
        <Button onClick={() => onChange([])}>텍스트 비우고 사진 선택</Button>
      ) : (
        <PageEditor
          pages={pages}
          onChange={onChange}
          singleReplacement={singleReplacement}
          maxPages={limits.maxPages}
          maxFileBytes={limits.maxFileBytes}
          acceptedTypes={["image/jpeg", "image/png"]}
          fileErrorMessage={`JPG·PNG 사진을 선택해 주세요. 최대 ${limits.maxPages}장, 한 장당 ${Math.round((limits.maxFileBytes / 1048576) * 10) / 10}MB입니다.`}
          footer={
            <p className="upload-hint">
              JPG·PNG · 최대 {limits.maxPages}장 · 한 장당{" "}
              {Math.round((limits.maxFileBytes / 1048576) * 10) / 10}MB
            </p>
          }
        />
      )}
      {!singleReplacement && (
        <section className="compact-upload">
          <Field label="테스트용 텍스트 입력 (사진 대신 사용)">
            <textarea
              aria-label="임시 테스트용 텍스트"
              placeholder="편지 내용을 입력해 테스트할 수 있어요."
              maxLength={20000}
              rows={5}
              disabled={hasPhotos}
              value={
                temporary
                  ? decodeURIComponent(
                      pages[0].src.slice(pages[0].src.indexOf(",") + 1),
                    )
                  : ""
              }
              onChange={(e) =>
                onChange(
                  e.target.value
                    ? [
                        {
                          id: temporary ? pages[0].id : createId(),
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
          </Field>
          <p className="upload-hint">
            최대 20,000자 · 사진과 텍스트 중 하나로 제출합니다.
          </p>
          {hasPhotos && (
            <Button onClick={() => onChange([])}>
              선택한 사진 비우고 텍스트 입력
            </Button>
          )}
        </section>
      )}
    </>
  );
}
