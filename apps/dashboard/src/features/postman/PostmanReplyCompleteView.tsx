import { useEffect, useState } from "react";
import { Button } from "../../shared/ui/Primitives";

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
  letterDate: string;
  category: string;
  pageCount: number;
  onGoHome: () => void;
}

/** P-08: Full-screen reply submission complete view (hides internal letter/reply IDs). */
export function PostmanCompleteView({
  letterDate,
  category,
  pageCount,
  onGoHome,
}: PostmanCompleteViewProps) {
  return (
    <div className="mobile-frame volunteer-page volunteer-v07">
      <div className="v07-center">
        <div className="v07-check-circle" aria-hidden="true">
          ✓
        </div>
        <h1 className="v07-title">답장 전송 완료</h1>
        <p className="v07-desc">
          온기에 잘 도착했어요.
          <br />
          직원이 확인한 뒤 사연자에게 전해져요.
        </p>

        <div className="v07-summary-card">
          <div className="v07-summary-row">
            <span className="v07-summary-label">편지</span>
            <strong className="v07-summary-value">
              {letterDate} · {category}
            </strong>
          </div>
          <div className="v07-summary-row">
            <span className="v07-summary-label">답장</span>
            <strong className="v07-summary-value">{pageCount}장</strong>
          </div>
        </div>
      </div>

      <div className="volunteer-bottom-action">
        <Button variant="primary" onClick={onGoHome}>
          처음으로
        </Button>
      </div>
    </div>
  );
}
