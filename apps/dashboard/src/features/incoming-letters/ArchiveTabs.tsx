import { navigate } from "../../app/router";
import { mailboxPath } from "./mailboxes";

export function ArchiveTabs({ active }: { active: "complete" | "trash" }) {
  return (
    <nav className="letter-archive-tabs" aria-label="처리된 편지 보기">
      <button
        type="button"
        aria-current={active === "complete" ? "page" : undefined}
        className={active === "complete" ? "active" : ""}
        onClick={() => navigate(mailboxPath("records"))}
      >
        처리 완료
      </button>
      <button
        type="button"
        aria-current={active === "trash" ? "page" : undefined}
        className={active === "trash" ? "active" : ""}
        onClick={() => navigate("staff/discards")}
      >
        휴지통
      </button>
    </nav>
  );
}
