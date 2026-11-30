interface ReminderModalProps {
  kind: "reminder";
  remainingDays: number;
  count: number;
  onPrimary: () => void;
  onDismiss: () => void;
}

interface ExpiredModalProps {
  kind: "expired";
  count: number;
  onPrimary: () => void;
  onDismiss: () => void;
}

interface FullModalProps {
  kind: "full";
  onPrimary: () => void;
  onDismiss: () => void;
}

export type PostmanNoticeModalProps =
  ReminderModalProps | ExpiredModalProps | FullModalProps;

function CloseIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M6 6L18 18M18 6L6 18"
        stroke="#1A1A1A"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function EnvelopeBadgeIcon() {
  return (
    <div className="postman-notice-icon" aria-hidden="true">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
        <rect
          x="3"
          y="5"
          width="18"
          height="14"
          rx="2.5"
          stroke="#7A5B00"
          strokeWidth="1.9"
        />
        <path
          d="M4.5 6.8L12 12.6L19.5 6.8"
          stroke="#7A5B00"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

function PaperPlaneBadgeIcon() {
  return (
    <div className="postman-notice-icon" aria-hidden="true">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
        <path
          d="M21 3L10 14"
          stroke="#7A5B00"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M21 3L14.2 21L10 14L3 9.8L21 3Z"
          stroke="#7A5B00"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

function ClockIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="6.25" stroke="#6E6A60" strokeWidth="1.4" />
      <path
        d="M8 4.8V8.2L10.3 9.6"
        stroke="#6E6A60"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Figma #1123:43 기반 온기 모바일 안내 모달 (2주 리마인드 / 3주 자동 반환 / 4통 한도 공용).
 */
export function PostmanNoticeModal(props: PostmanNoticeModalProps) {
  const isReminder = props.kind === "reminder";
  const isFull = props.kind === "full";

  return (
    <div
      className="camera-dialog-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={
        isReminder
          ? "답장 리마인드 안내"
          : isFull
            ? "내 답장함 한도 안내"
            : "편지 자동 반환 안내"
      }
    >
      <div className="p02-claimed-modal postman-notice-modal">
        <div className="p02-modal-header">
          <button
            type="button"
            className="p02-modal-close"
            aria-label="안내 닫기"
            onClick={props.onDismiss}
          >
            <CloseIcon />
          </button>
        </div>

        <div className="p02-claimed-hero">
          {isReminder || isFull ? (
            <EnvelopeBadgeIcon />
          ) : (
            <PaperPlaneBadgeIcon />
          )}
          <h2 className="p02-claimed-title">
            {isReminder
              ? "아직 답장을 기다리는 편지가 있어요"
              : isFull
                ? "내 답장함에 편지가 가득 찼어요"
                : "편지가 다시 편지함으로 돌아갔어요"}
          </h2>
        </div>

        {isReminder ? (
          <>
            <div className="postman-notice-copy">
              <p>
                내 답장함에 담아둔 편지 중
                <br />
                아직 답장하지 않은 편지
                {props.count > 1 ? ` ${props.count}통` : ""}가 있어요.
              </p>
              <p>
                {props.remainingDays}일 안에 답장하지 않으면
                <br />
                편지가 자동으로 편지함에 돌아가요.
              </p>
            </div>

            <div className="postman-notice-time-box">
              <ClockIcon />
              <span>답장할 수 있는 시간 {props.remainingDays}일 남음</span>
            </div>

            <div className="postman-notice-actions">
              <button
                type="button"
                className="p02-claimed-cta"
                onClick={props.onPrimary}
              >
                답장하러 가기
              </button>
              <button
                type="button"
                className="postman-notice-skip"
                onClick={props.onDismiss}
              >
                나중에 답장할게요
              </button>
            </div>
          </>
        ) : isFull ? (
          <>
            <div className="postman-notice-copy">
              <p>
                이미 네 통의 편지가 담겨 있어요.
                <br />
                먼저 답장을 보내고 새로운 편지를 담아 주세요.
              </p>
            </div>

            <div className="postman-notice-actions">
              <button
                type="button"
                className="p02-claimed-cta"
                onClick={props.onPrimary}
              >
                내 답장함으로 가기
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="postman-notice-copy">
              <p>
                답장을 기다리던 편지
                {props.count > 1 ? ` ${props.count}통` : ""}가
                <br />
                3주 동안 답장을 받지 못해
                <br />
                다시 편지함으로 돌아갔어요.
              </p>
              <p>새로운 편지를 만나보세요!</p>
            </div>

            <div className="postman-notice-actions">
              <button
                type="button"
                className="p02-claimed-cta"
                onClick={props.onPrimary}
              >
                편지함 둘러보기
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
