import { Button } from "../../shared/ui/Primitives";
import { formatBatchLabel } from "./format";

interface VolunteerCompleteViewProps {
  region: string;
  collectedAt: string;
  letterCount: number;
  onResetToHome: () => void;
}

/**
 * V-07: Batch submission complete screen.
 * Intentionally hides internal letter IDs/codes from volunteers, showing only batch & count.
 */
export function VolunteerCompleteView({
  region,
  collectedAt,
  letterCount,
  onResetToHome,
}: VolunteerCompleteViewProps) {
  return (
    <div className="mobile-frame volunteer-page volunteer-v07">
      <div className="v07-center">
        <div className="v07-check-circle" aria-hidden="true">
          ✓
        </div>
        <h1 className="v07-title">{letterCount}통 전송 완료</h1>
        <p className="v07-desc">
          온기에 잘 도착했어요.
          <br />
          빠른 수거 덕분에 고민이 더 빨리 닿았어요.
        </p>

        <div className="v07-summary-card">
          <div className="v07-summary-row">
            <span className="v07-summary-label">묶음</span>
            <strong className="v07-summary-value">
              {formatBatchLabel(collectedAt, region)}
            </strong>
          </div>
          <div className="v07-summary-row">
            <span className="v07-summary-label">편지</span>
            <strong className="v07-summary-value">{letterCount}통</strong>
          </div>
        </div>
      </div>

      <div className="volunteer-bottom-action">
        <Button variant="primary" onClick={onResetToHome}>
          처음으로
        </Button>
      </div>
    </div>
  );
}
