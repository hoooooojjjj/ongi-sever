import { apiMode } from "./api-mode";
import { MvpPageEditor } from "./MvpPageEditor";
import { useState } from "react";
import type { Page } from "./model";
import { samplePage } from "./fixtures";
import { PageEditor } from "../../shared/ui/PageEditor";
import { Button, Field } from "../../shared/ui/Primitives";

/** Demo content and quality controls stay outside the reusable image editor. */
export function PrototypePageEditor({
  pages,
  onChange,
  reply = false,
}: {
  pages: Page[];
  onChange: (pages: Page[]) => void;
  reply?: boolean;
}) {
  const [quality, setQuality] = useState("정상");
  if (apiMode()) return <MvpPageEditor pages={pages} onChange={onChange} />;
  return (
    <PageEditor
      pages={pages}
      onChange={onChange}
      pageLabel={reply ? "답장" : "편지"}
      fileErrorMessage="JPG·PNG·WebP 파일만 가능하며 장당 500KB 이하를 사용해 주세요. 실제 편지는 등록하지 마세요."
      validateAddition={() =>
        quality === "정상"
          ? ""
          : `모의 품질 확인: ${quality} 상태입니다. 정상으로 바꾸고 다시 등록해 주세요. 실제 이미지 분석은 하지 않습니다.`
      }
      header={
        <details className="upload-demo-tools">
          <summary>시연 설정</summary>
          <p className="muted">
            파일은 이 브라우저의 시연 저장소에만 보관됩니다. 실제
            편지·개인정보는 등록하지 마세요.
          </p>
          <Field label="모의 이미지 품질">
            <select
              value={quality}
              onChange={(e) => setQuality(e.target.value)}
            >
              {["정상", "흐림", "어두움", "그림자", "잘림"].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </Field>
        </details>
      }
      renderActions={({ appendPages, reading }) => (
        <details className="upload-demo-tools">
          <summary>샘플로 테스트</summary>
          <Button
            disabled={reading}
            onClick={() => appendPages([samplePage(pages.length, reply)])}
          >
            시연용 샘플 이미지 추가
          </Button>
          {pages.length > 0 && (
            <Button
              onClick={() =>
                onChange([
                  ...pages.slice(0, -1),
                  samplePage(pages.length - 1, reply),
                ])
              }
            >
              마지막 장 샘플로 다시 등록
            </Button>
          )}
        </details>
      )}
      footer={
        <p className="muted">
          {pages.length}장 · 여러 장을 하나의 편지로 묶습니다. 카메라·품질
          분석은 모의 기능입니다.
        </p>
      }
    />
  );
}
