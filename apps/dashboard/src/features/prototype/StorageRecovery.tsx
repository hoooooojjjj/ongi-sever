import { useState } from "react";
import { Button, Card, Modal } from "../../shared/ui/Primitives";
import type { PrototypeDataService } from "./service";

export function StorageRecovery({
  data,
  error,
}: {
  data: Pick<PrototypeDataService, "recovery" | "demo">;
  error: string;
}) {
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [failure, setFailure] = useState("");
  async function run(reset = false) {
    setBusy(true);
    setFailure("");
    try {
      if (reset) await data.demo.reset();
      else await data.recovery.refresh();
    } catch {
      setFailure(
        "저장소를 사용할 수 없습니다. 접근 권한·저장 공간이나 복구된 데이터를 확인한 뒤 다시 시도해 주세요.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mobile-frame">
      <Card>
        <h1>시연 저장소 복구가 필요합니다</h1>
        <p role="alert">{error}</p>
        <p>
          기존 저장값을 임의로 삭제하거나 초기 데이터로 교체하지 않습니다. 정상
          데이터가 복구되면 다시 읽어 계속할 수 있습니다.
        </p>
        <Button disabled={busy} onClick={() => void run()}>
          저장 데이터 다시 읽기
        </Button>
        <Button disabled={busy} onClick={() => setConfirm(true)}>
          시연 데이터 초기화…
        </Button>
        {busy && <p role="status">저장소를 확인하고 있습니다.</p>}
        {failure && <p role="alert">{failure}</p>}
      </Card>
      {confirm && (
        <Modal
          title="시연 데이터를 초기화할까요?"
          onClose={() => {
            if (!busy) setConfirm(false);
          }}
        >
          <p>
            이 브라우저의 공통 편지·답장·폴더·분석·처리 이력을 초기 합성
            데이터로 교체합니다. 기존 저장값을 복구할 수 없다면 먼저 별도로
            보존해 주세요. 미전송 초안은 삭제하지 않습니다.
          </p>
          <Button disabled={busy} onClick={() => setConfirm(false)}>
            취소
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => void run(true)}
          >
            기존 저장값을 교체하고 초기화
          </Button>
          {failure && <p role="alert">{failure}</p>}
        </Modal>
      )}
    </main>
  );
}
