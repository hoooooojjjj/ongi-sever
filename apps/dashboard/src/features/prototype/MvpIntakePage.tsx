import { createId } from "../../shared/id";
import { useState } from "react";
import { usePrototype, useTask } from "./PrototypeContext";
import { MvpPageEditor } from "./MvpPageEditor";
import type { Page } from "./model";
import { Button, TaskFeedback } from "../../shared/ui/Primitives";
export function MvpIntakePage() {
  const { data } = usePrototype(),
    task = useTask();
  const [draftId, setDraftId] = useState(() => createId());
  const [collectedAt, setCollectedAt] = useState(() =>
    new Date().toISOString(),
  );
  const [region, setRegion] = useState("서울"),
    [pages, setPages] = useState<Page[]>([]);
  return (
    <main className="mobile-frame">
      <h1>간단 편지 접수</h1>
      <p>
        한 번 제출할 때 한 통을 등록합니다. 여러 통을 묶으려면 봉사자 화면을
        사용하세요.
      </p>
      <label>
        수거 지역
        <input value={region} onChange={(e) => setRegion(e.target.value)} />
      </label>
      <MvpPageEditor pages={pages} onChange={setPages} />
      <Button
        disabled={task.busy || !pages.length || !region.trim()}
        onClick={() =>
          void task.run(async () => {
            await data.uploadBatch({
              region,
              collectedAt,
              volunteer: "시연 봉사자",
              letters: [{ id: draftId, pages }],
            });
            setPages([]);
            setDraftId(createId());
            setCollectedAt(new Date().toISOString());
          }, "접수했습니다. 직원 화면에서 처리 상태를 확인하세요.")
        }
      >
        접수 · OCR/AI 분석
      </Button>
      <TaskFeedback {...task} />
      <a href="/dashboard/">직원 화면으로</a>
    </main>
  );
}
