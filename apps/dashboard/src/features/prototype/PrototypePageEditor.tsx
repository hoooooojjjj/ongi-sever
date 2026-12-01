import { apiMode } from "./api-mode";
import { MvpPageEditor } from "./MvpPageEditor";
import type { Page } from "./model";
import { PageEditor } from "../../shared/ui/PageEditor";

/** Demo content and quality controls stay outside the reusable image editor. */
export function PrototypePageEditor({
  pages,
  onChange,
  reply = false,
  singleReplacement = false,
}: {
  pages: Page[];
  onChange: (pages: Page[]) => void;
  reply?: boolean;
  singleReplacement?: boolean;
}) {
  if (apiMode())
    return (
      <MvpPageEditor
        pages={pages}
        onChange={onChange}
        singleReplacement={singleReplacement}
      />
    );
  return (
    <PageEditor
      singleReplacement={singleReplacement}
      pages={pages}
      onChange={onChange}
      pageLabel={reply ? "답장" : "편지"}
      fileErrorMessage="JPG·PNG·WebP 파일만 가능하며 장당 500KB 이하를 사용해 주세요. 실제 편지는 등록하지 마세요."
      footer={
        <p className="muted">
          {pages.length}장 · 여러 장을 하나의 편지로 묶습니다. 카메라·품질
          분석은 모의 기능입니다.
        </p>
      }
    />
  );
}
