import type { Letter, Reply } from "../features/prototype/model";
import {
  letterNavigation,
  mailboxCounts,
  mailboxPath,
} from "../features/incoming-letters/mailboxes";
import {
  replyMailboxes,
  replyMailboxCounts,
  replyMailboxPath,
  isReplyMailboxId,
} from "../features/reply-review/mailboxes";
import { Badge } from "../shared/ui/Primitives";

export function StaffNavigation({
  route,
  letters,
  replies,
}: {
  route: string[];
  letters: Letter[];
  replies: Reply[];
}) {
  const letterCounts = mailboxCounts(letters),
    replyCounts = replyMailboxCounts(replies);
  const letterArea = ["letters", "folders", "discards", "assignments"].includes(
    route[1],
  );
  const letterBox =
    route[1] === "assignments"
      ? "reply"
      : ["review", "held", "reply"].includes(route[2])
        ? route[2]
        : "all";
  const replyBox = isReplyMailboxId(route[2]) ? route[2] : "intake";
  const linkProps = (active: boolean) => ({
    className: active ? "active" : "",
    "aria-current": active ? ("page" as const) : undefined,
  });
  return (
    <nav aria-label="직원 메뉴">
      <div className="nav-group">
        <a className="nav-parent" href={"#/" + mailboxPath("all")}>
          고민 편지 접수·분류
        </a>
        <div
          className="nav-children"
          role="group"
          aria-label="고민 편지 접수·분류 메뉴"
        >
          {letterNavigation.map((m) => (
            <a
              key={m.id}
              href={"#/" + mailboxPath(m.id)}
              {...linkProps(letterArea && letterBox === m.id)}
            >
              {m.label}
              <Badge
                tone={
                  m.id === "held" || m.id === "review" ? "warning" : "neutral"
                }
              >
                {letterCounts[m.id]}
              </Badge>
            </a>
          ))}
        </div>
      </div>
      <a href="#/staff/meetings" {...linkProps(route[1] === "meetings")}>
        고위험군 회의
        <Badge>{letters.filter((l) => l.status === "meeting").length}</Badge>
      </a>
      <div className="nav-group">
        <a className="nav-parent" href={"#/" + replyMailboxPath("intake")}>
          답장 접수·검수
        </a>
        <div
          className="nav-children"
          role="group"
          aria-label="답장 접수·검수 메뉴"
        >
          {replyMailboxes.map((m) => (
            <a
              key={m.id}
              href={"#/" + replyMailboxPath(m.id)}
              {...linkProps(route[1] === "replies" && replyBox === m.id)}
            >
              {m.label}
              <Badge tone={m.id === "review" ? "warning" : "neutral"}>
                {replyCounts[m.id]}
              </Badge>
            </a>
          ))}
        </div>
      </div>
    </nav>
  );
}
