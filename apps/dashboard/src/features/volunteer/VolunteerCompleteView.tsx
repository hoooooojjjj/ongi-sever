import { formatAutoRecordedTime } from "./format";

interface VolunteerCompleteViewProps {
  region: string;
  collectedAt: string;
  letterCount: number;
  onResetToHome: () => void;
}

function CompleteCheckIcon() {
  return (
    <svg
      width="40"
      height="40"
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M8.5 20.5L16.5 28.5L31.5 12.5"
        stroke="#1A1A1A"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * V-07: Batch upload complete screen (Figma #930:396).
 * Intentionally hides internal letter IDs/codes from volunteers, showing only intake time & count.
 */
export function VolunteerCompleteView({
  collectedAt,
  letterCount,
  onResetToHome,
}: VolunteerCompleteViewProps) {
  return (
    <div className="mobile-frame volunteer-page volunteer-v07">
      <div className="v07-body">
        <div className="v07-check-circle" aria-hidden="true">
          <CompleteCheckIcon />
        </div>
        <h1 className="v07-title">{letterCount}명의 고민 편지 업로드 완료</h1>
        <p className="v07-desc">
          온기에 잘 도착했어요.
          <br />
          빠른 수거 덕분에 고민이 더 빨리 닿았어요.
        </p>

        <div className="v07-summary-card">
          <div className="v07-summary-row">
            <span className="v07-summary-label">접수 시간</span>
            <strong className="v07-summary-value">
              {formatAutoRecordedTime(collectedAt)}
            </strong>
          </div>
          <div className="v07-summary-row">
            <span className="v07-summary-label">고민 편지</span>
            <strong className="v07-summary-value">{letterCount}명</strong>
          </div>
        </div>
      </div>

      <footer className="v07-footer">
        <button type="button" className="v07-home-btn" onClick={onResetToHome}>
          처음으로
        </button>
      </footer>
    </div>
  );
}
