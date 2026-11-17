import { useState } from "react";
import { navigate } from "../../app/router";
import {
  Button,
  Card,
  Field,
  TaskFeedback,
  dateLabel,
} from "../../shared/ui/Primitives";
import { usePrototype, useTask } from "../prototype/PrototypeContext";
import type { Letter } from "../prototype/model";
import { mailboxPath } from "./mailboxes";

export function HeldLetterPanel({ letter }: { letter: Letter }) {
  const { data } = usePrototype();
  const task = useTask();
  const [reason, setReason] = useState(letter.holdReason ?? "");
  const [memo, setMemo] = useState(letter.memo);
  const changed = reason !== (letter.holdReason ?? "") || memo !== letter.memo;
  return (
    <Card className="highlight">
      <h2>직원 보류 · 분류 미확정</h2>
      <p>
        {letter.heldAt
          ? `보류 시각 ${dateLabel(letter.heldAt)}`
          : "이전 보류 시각 기록 없음"}
      </p>
      <p>
        OCR·AI 분석이 끝나거나 7일이 지나도 우체부에게 전달되지 않습니다. 메모를
        저장한 뒤 보류를 해제하면 분류 검토를 재개합니다.
      </p>
      <Field label="보류 사유">
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <Field label="보류 중 직원 메모">
        <textarea value={memo} onChange={(e) => setMemo(e.target.value)} />
      </Field>
      <TaskFeedback {...task} />
      <div className="row">
        <Button
          disabled={task.busy || !reason.trim() || !changed}
          onClick={() => {
            void task.run(
              () => data.updateHeld({ id: letter.id, reason, memo }),
              "보류 사유와 메모를 저장했습니다.",
            );
          }}
        >
          보류 메모 저장
        </Button>
        <Button
          variant="primary"
          disabled={task.busy || changed}
          onClick={async () => {
            if (await task.run(() => data.resumeReview(letter.id)))
              navigate(mailboxPath("review", letter.folderId, letter.id));
          }}
        >
          보류 해제 · 검토 재개
        </Button>
      </div>
      {changed && <small>변경한 보류 사유와 메모를 먼저 저장해 주세요.</small>}
    </Card>
  );
}
