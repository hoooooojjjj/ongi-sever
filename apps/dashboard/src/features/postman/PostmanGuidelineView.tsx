import type { ReactNode } from "react";

interface GuidelineRow {
  id: string;
  title: string;
  description: string;
  icon: ReactNode;
}

const P05_GUIDELINES: GuidelineRow[] = [
  {
    id: "empathy",
    title: "공감 · 경청으로 시작해요",
    description: "“많이 힘드셨겠어요”처럼 마음을 먼저 들어 주세요",
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
      </svg>
    ),
  },
  {
    id: "no-lecture",
    title: "훈계 · 조언 어조는 피해요",
    description: "“~해야 해요” 대신 함께 고민하는 말투로",
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        <line x1="9.5" y1="8.5" x2="14.5" y2="13.5" />
        <line x1="14.5" y1="8.5" x2="9.5" y2="13.5" />
      </svg>
    ),
  },
  {
    id: "privacy",
    title: "개인정보는 적지 않아요",
    description: "우체부 · 사연자 이름, 연락처, 주소, SNS",
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="4" y="11" width="16" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      </svg>
    ),
  },
  {
    id: "qr",
    title: "상담 안내 QR을 함께 넣어요",
    description: "답장 마지막 장에 동봉",
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <path d="M14 14h3v3h-3z" />
        <path d="M20 14v3" />
        <path d="M14 20h6" />
      </svg>
    ),
  },
  {
    id: "handwriting",
    title: "또박또박, 한 장에 한 면만",
    description: "촬영과 검수를 위해 뒷면은 비워 주세요",
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    ),
  },
];

/** P-05: Full-screen reply writing guidelines page matching Figma node 972:844. */
export function PostmanGuidelineView({ onBack }: { onBack: () => void }) {
  return (
    <div className="mobile-frame postman-page postman-p05">
      <div className="p02-topbar p05-topbar">
        <button
          type="button"
          className="p02-close-btn"
          aria-label="뒤로가기"
          onClick={onBack}
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M15 6L9 12L15 18"
              stroke="#1A1A1A"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <strong className="p02-date">작성 가이드라인</strong>
        <span className="p02-topbar-spacer" aria-hidden="true" />
      </div>

      <div className="p05-body">
        <header className="p05-header">
          <h1 className="p05-title">답장 쓰기 전에 확인해 주세요</h1>
          <p className="p05-subtitle">온기 검수도 같은 기준으로 확인해요.</p>
        </header>

        <ul className="p05-list">
          {P05_GUIDELINES.map((item) => (
            <li className="p05-row" key={item.id}>
              <div className="p05-icon-box">{item.icon}</div>
              <div className="p05-row-text">
                <strong className="p05-row-title">{item.title}</strong>
                <p className="p05-row-desc">{item.description}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
