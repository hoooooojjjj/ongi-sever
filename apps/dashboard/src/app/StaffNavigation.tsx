import type { Letter, Reply } from "../features/prototype/model";
import { mailboxPath } from "../features/incoming-letters/mailboxes";
import { replyMailboxPath } from "../features/reply-review/mailboxes";
import { apiMode } from "../features/prototype/api-mode";

export function StaffNavigation({
  route,
  letters,
  replies,
  onLogout,
}: {
  route: string[];
  letters: Letter[];
  replies: Reply[];
  onLogout?: () => void;
}) {
  // Figma Spec:
  // - 고민 편지 분류: 미분류 우선 검토(고위험 의심 + 판독 불가)
  // - 회의 안건: 다음 회의 안건 수(재논의 포함)
  // - 답장 검수: 확인 필요(판독 불가 + 재작성 검토)
  // 건수가 0이면 배지 숨김
  const pendingLetters = letters.filter((l) => l.status === "pending");
  const letterUrgentCount = pendingLetters.filter(
    (l) =>
      l.analysis?.kind === "risk" ||
      (l.riskSignal && l.riskSignal !== "-") ||
      l.analysis?.kind === "unreadable" ||
      l.processing?.ocrStatus === "unreadable",
  ).length;

  const meetingCount = letters.filter((l) => l.status === "meeting").length;

  const replyUrgentCount = replies.filter(
    (r) =>
      r.status === "review" &&
      (r.recommendation === "rewrite" ||
        r.recommendation === "unreadable" ||
        r.processing?.ocrStatus === "unreadable"),
  ).length;

  const isMeetingActive = route[1] === "meetings";
  const isReplyActive = route[1] === "replies";
  const isLetterActive = !isMeetingActive && !isReplyActive;

  return (
    <div className="sidebar-container">
      {/* Brand Logo & Title */}
      <a
        className="sidebar-brand"
        href={"#/" + mailboxPath("all")}
        title="온기 관리자"
      >
        <span className="sidebar-logo" aria-hidden="true">
          <svg
            width="24"
            height="18"
            viewBox="0 0 24 18"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <rect width="24" height="18" rx="3" fill="#FDD509" />
            <path
              d="M3 4L12 11L21 4"
              stroke="#1A1A1A"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <span className="sidebar-title">온기 관리자</span>
      </a>

      {/* Navigation Menu */}
      <nav className="sidebar-nav" aria-label="직원 업무 메뉴">
        {/* Menu 1: 고민 편지 분류 */}
        <a
          href={"#/" + mailboxPath("all")}
          className={`sidebar-menu-item ${isLetterActive ? "active" : ""}`}
          aria-current={isLetterActive ? "page" : undefined}
          title="고민 편지 접수·분류"
          aria-label="고민 편지 접수·분류"
        >
          <span className="sidebar-icon" aria-hidden="true">
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M5.33325 5.33331C5.70145 5.33331 5.99992 5.63331 5.99992 5.99998C5.99992 6.36665 5.70145 6.66665 5.33325 6.66665H3.99992C3.63172 6.66665 3.33325 6.36665 3.33325 5.99998C3.33325 5.63331 3.63172 5.33331 3.99992 5.33331H5.33325Z"
                fill="currentColor"
              />
              <path
                d="M11.3333 2C13.5424 2 15.3333 3.79333 15.3333 6V11.3333C15.3333 12.0667 14.7366 12.6667 14 12.6667H8.80009C8.72643 12.6667 8.66663 12.7267 8.66663 12.8V13.3333C8.66663 13.7 8.36816 14 7.99996 14C7.63176 14 7.33329 13.7 7.33329 13.3333V12.8C7.33329 12.7267 7.27349 12.6667 7.19983 12.6667H1.99996C1.26356 12.6667 0.666626 12.0667 0.666626 11.3333V6C0.666626 3.79333 2.45749 2 4.66663 2H11.3333ZM4.66663 3.33333C3.19389 3.33333 1.99996 4.52667 1.99996 6V11.2C1.99996 11.2733 2.05976 11.3333 2.13343 11.3333H7.19983C7.27349 11.3333 7.33329 11.2733 7.33329 11.2V6C7.33329 4.52667 6.13936 3.33333 4.66663 3.33333Z"
                fillRule="evenodd"
                clipRule="evenodd"
                fill="currentColor"
              />
            </svg>
          </span>
          <span className="sidebar-label">고민 편지 분류</span>
          {letterUrgentCount > 0 && (
            <span className="sidebar-badge">검토 {letterUrgentCount}</span>
          )}
        </a>

        {/* Menu 2: 회의 안건 */}
        <a
          href="#/staff/meetings"
          className={`sidebar-menu-item ${isMeetingActive ? "active" : ""}`}
          aria-current={isMeetingActive ? "page" : undefined}
          title="회의 안건"
          aria-label="회의 안건"
        >
          <span className="sidebar-icon" aria-hidden="true">
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M0 13V11.95C0 11.4722 0.244444 11.0833 0.733333 10.7833C1.22222 10.4833 1.86667 10.3333 2.66667 10.3333C2.81111 10.3333 2.95 10.3361 3.08333 10.3417C3.21667 10.3472 3.34444 10.3611 3.46667 10.3833C3.31111 10.6167 3.19444 10.8611 3.11667 11.1167C3.03889 11.3722 3 11.6389 3 11.9167V13H0ZM4 13V11.9167C4 11.5611 4.09722 11.2361 4.29167 10.9417C4.48611 10.6472 4.76111 10.3889 5.11667 10.1667C5.47222 9.94444 5.89722 9.77778 6.39167 9.66667C6.88611 9.55556 7.42222 9.5 8 9.5C8.58889 9.5 9.13056 9.55556 9.625 9.66667C10.1194 9.77778 10.5444 9.94444 10.9 10.1667C11.2556 10.3889 11.5278 10.6472 11.7167 10.9417C11.9056 11.2361 12 11.5611 12 11.9167V13H4ZM13 13V11.9167C13 11.6278 12.9639 11.3556 12.8917 11.1C12.8194 10.8444 12.7111 10.6056 12.5667 10.3833C12.6889 10.3611 12.8139 10.3472 12.9417 10.3417C13.0694 10.3361 13.2 10.3333 13.3333 10.3333C14.1333 10.3333 14.7778 10.4806 15.2667 10.775C15.7556 11.0694 16 11.4611 16 11.95V13H13ZM2.66667 9.66667C2.3 9.66667 1.98611 9.53611 1.725 9.275C1.46389 9.01389 1.33333 8.7 1.33333 8.33333C1.33333 7.95556 1.46389 7.63889 1.725 7.38333C1.98611 7.12778 2.3 7 2.66667 7C3.04444 7 3.36111 7.12778 3.61667 7.38333C3.87222 7.63889 4 7.95556 4 8.33333C4 8.7 3.87222 9.01389 3.61667 9.275C3.36111 9.53611 3.04444 9.66667 2.66667 9.66667ZM13.3333 9.66667C12.9667 9.66667 12.6528 9.53611 12.3917 9.275C12.1306 9.01389 12 8.7 12 8.33333C12 7.95556 12.1306 7.63889 12.3917 7.38333C12.6528 7.12778 12.9667 7 13.3333 7C13.7111 7 14.0278 7.12778 14.2833 7.38333C14.5389 7.63889 14.6667 7.95556 14.6667 8.33333C14.6667 8.7 14.5389 9.01389 14.2833 9.275C14.0278 9.53611 13.7111 9.66667 13.3333 9.66667ZM8 9C7.44444 9 6.97222 8.80556 6.58333 8.41667C6.19444 8.02778 6 7.55556 6 7C6 6.43333 6.19444 5.95833 6.58333 5.575C6.97222 5.19167 7.44444 5 8 5C8.56667 5 9.04167 5.19167 9.425 5.575C9.80833 5.95833 10 6.43333 10 7C10 7.55556 9.80833 8.02778 9.425 8.41667C9.04167 8.80556 8.56667 9 8 9Z"
                fill="currentColor"
              />
            </svg>
          </span>
          <span className="sidebar-label">회의 안건</span>
          {meetingCount > 0 && (
            <span className="sidebar-badge">논의 전 {meetingCount}</span>
          )}
        </a>

        {/* Menu 3: 답장 검수 */}
        <a
          href={"#/" + replyMailboxPath("review")}
          className={`sidebar-menu-item ${isReplyActive ? "active" : ""}`}
          aria-current={isReplyActive ? "page" : undefined}
          title="답장 검수"
          aria-label="답장 검수"
        >
          <span className="sidebar-icon" aria-hidden="true">
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M2.36842 11.2631C1.9921 11.2631 1.66995 11.1292 1.40197 10.8612C1.13399 10.5932 1 10.271 1 9.89472V4.52368C1 4.35263 1.04846 4.18442 1.14539 4.01907C1.24232 3.85372 1.37632 3.72543 1.54737 3.63421L6.81578 1L11.9816 3.63421C12.1184 3.70263 12.2353 3.81096 12.3322 3.95921C12.4291 4.10745 12.4947 4.2614 12.5289 4.42105H10.5276L6.81578 2.53947L2.36842 4.74605V11.2631ZM4.42105 14C4.04473 14 3.72258 13.866 3.4546 13.598C3.18662 13.33 3.05263 13.0079 3.05263 12.6316V6.47368C3.05263 6.09736 3.18662 5.77521 3.4546 5.50723C3.72258 5.23925 4.04473 5.10526 4.42105 5.10526H13.3158C13.6921 5.10526 14.0142 5.23925 14.2822 5.50723C14.5502 5.77521 14.6842 6.09736 14.6842 6.47368V12.6316C14.6842 13.0079 14.5502 13.33 14.2822 13.598C14.0142 13.866 13.6921 14 13.3158 14H4.42105ZM8.86841 10.1342L13.3158 7.84209V6.47368L8.86841 8.76578L4.42105 6.47368V7.84209L8.86841 10.1342Z"
                fill="currentColor"
              />
            </svg>
          </span>
          <span className="sidebar-label">답장 검수</span>
          {replyUrgentCount > 0 && (
            <span className="sidebar-badge">확인 {replyUrgentCount}</span>
          )}
        </a>
      </nav>

      {/* Spacer to push profile to bottom */}
      <div className="sidebar-spacer" aria-hidden="true" />

      {/* Bottom User Profile */}
      <div className="sidebar-profile">
        <div className="sidebar-avatar" aria-hidden="true">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M12 12C14.2091 12 16 10.2091 16 8C16 5.79086 14.2091 4 12 4C9.79086 4 8 5.79086 8 8C8 10.2091 9.79086 12 12 12Z"
              fill="#6E6A60"
            />
            <path
              d="M4 20C4 16.6863 7.58172 14 12 14C16.4183 14 20 16.6863 20 20"
              stroke="#6E6A60"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <div className="sidebar-user-info">
          <span className="sidebar-user-name">온기 직원</span>
          <span className="sidebar-user-desc">
            {apiMode() ? "공유 MVP 시연 중" : "운영팀 · 자동 로그인 중"}
          </span>
        </div>
        {onLogout && (
          <button
            type="button"
            className="sidebar-logout-btn"
            onClick={onLogout}
          >
            로그아웃
          </button>
        )}
      </div>
    </div>
  );
}
