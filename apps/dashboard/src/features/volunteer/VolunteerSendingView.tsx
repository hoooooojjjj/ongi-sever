import { useEffect, useState } from "react";

interface VolunteerSendingViewProps {
  letterCount: number;
}

/**
 * V-06: Batch upload loading screen with back-navigation and tab-close warnings.
 */
export function VolunteerSendingView({
  letterCount,
}: VolunteerSendingViewProps) {
  const [backWarning, setBackWarning] = useState(false);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };

    window.history.pushState({ volunteerSending: true }, "");
    const handlePopState = () => {
      window.history.pushState({ volunteerSending: true }, "");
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
        <h1 className="v06-title">고민 편지 {letterCount}통을 보내고 있어요</h1>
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
