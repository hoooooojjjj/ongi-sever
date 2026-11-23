import { useEffect, useState } from "react";
import { Button } from "../../shared/ui/Primitives";

function MailEnvelopeIcon() {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m4.5 7 7.5 6 7.5-6" />
    </svg>
  );
}

/** Full-screen reply upload loading view with back/unload protection. */
export function PostmanSendingView({ pageCount }: { pageCount: number }) {
  const [backWarning, setBackWarning] = useState(false);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };

    window.history.pushState({ postmanSending: true }, "");
    const handlePopState = () => {
      window.history.pushState({ postmanSending: true }, "");
      setBackWarning(true);
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  return (
    <div
      className="mobile-frame volunteer-page volunteer-v06"
      role="status"
      aria-live="polite"
    >
      <div className="v06-center">
        <div className="v06-spinner" aria-hidden="true" />
        <h1 className="v06-title">답장 {pageCount}장을 보내고 있어요</h1>
        <p className="v06-desc">화면을 닫지 말아 주세요</p>
        {backWarning && (
          <p className="v06-warning" role="alert">
            전송이 끝날 때까지 뒤로가기나 앱 종료를 잠시 기다려 주세요.
          </p>
        )}
      </div>
    </div>
  );
}

interface PostmanCompleteViewProps {
  collectedDate: string;
  submittedDate: string;
  pageCount: number;
  onGoHome: () => void;
  onChooseAnother: () => void;
}

/** P-08: Full-screen reply submission complete view with subtle celebration animation. */
export function PostmanCompleteView({
  collectedDate,
  submittedDate,
  pageCount,
  onGoHome,
  onChooseAnother,
}: PostmanCompleteViewProps) {
  return (
    <div className="mobile-frame volunteer-page postman-p08">
      <div className="p08-center">
        <div className="p08-icon-stage" aria-hidden="true">
          <span className="p08-ring" />
          <span className="p08-sparkle p08-sparkle-1" />
          <span className="p08-sparkle p08-sparkle-2" />
          <span className="p08-sparkle p08-sparkle-3" />
          <span className="p08-sparkle p08-sparkle-4" />
          <span className="p08-sparkle p08-sparkle-5" />
          <span className="p08-sparkle p08-sparkle-6" />
          <div className="p08-icon-circle">
            <MailEnvelopeIcon />
          </div>
        </div>

        <h1 className="p08-title">답장 전송 완료</h1>
        <p className="p08-desc">
          수고하셨어요, 우체부님!
          <br />
          당신의 따뜻한 온기가 사연자에게 닿을 거예요.
        </p>

        <div className="p08-summary-pill">
          <strong className="p08-summary-strong">
            {collectedDate} 편지 답장
          </strong>
          <span className="p08-summary-meta">
            {" "}
            · {pageCount}장 · {submittedDate} 제출
          </span>
        </div>
      </div>

      <div className="volunteer-bottom-action p08-bottom-actions">
        <Button variant="primary" onClick={onGoHome}>
          처음으로 돌아가기
        </Button>
        <button
          type="button"
          className="p08-secondary-link"
          onClick={onChooseAnother}
        >
          다른 고민 편지 고르기
        </button>
      </div>
    </div>
  );
}
