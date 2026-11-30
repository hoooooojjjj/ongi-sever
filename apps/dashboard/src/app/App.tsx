import { apiMode } from "../features/prototype/api-mode";
import { MvpIntakePage } from "../features/prototype/MvpIntakePage";
import { useState } from "react";
import {
  PrototypeProvider,
  usePrototype,
  useTask,
} from "../features/prototype/PrototypeContext";
import { demoPostmen } from "../features/prototype/fixtures";
import { isMailboxId } from "../features/incoming-letters/mailboxes";
import { isReplyMailboxId } from "../features/reply-review/mailboxes";
import { StaffNavigation } from "./StaffNavigation";
import type { Role } from "../features/prototype/model";
import { IncomingLettersPage } from "../features/incoming-letters/IncomingLettersPage";
import { AssignmentsPage } from "../features/incoming-letters/AssignmentsPage";
import { ReplyReviewPage } from "../features/reply-review/ReplyReviewPage";
import { MeetingsPage } from "../features/meetings/MeetingsPage";
import { VolunteerPage } from "../features/volunteer/VolunteerPage";
import { PostmanPage } from "../features/postman/PostmanPage";
import { useStoredState } from "../shared/useStoredState";
import { Button, Empty, TaskFeedback } from "../shared/ui/Primitives";
import { navigate, useRoute } from "./router";
import { DevelopmentGuide } from "./DevelopmentGuide";
interface DemoSession {
  staff: boolean;
  volunteer: string;
  postman: string;
}
const defaultSession: DemoSession = {
  staff: true,
  volunteer: "시연 봉사자",
  postman: demoPostmen[0],
};
export function App() {
  return (
    <PrototypeProvider>
      <PrototypeApp />
    </PrototypeProvider>
  );
}
function PrototypeApp() {
  const route = useRoute();
  const { state, data, storageWarning, processingError } = usePrototype();
  const task = useTask();
  const [saved, saveSession, sessionError] = useStoredState<DemoSession>(
    "ongi.prototype.session",
    defaultSession,
  );
  const [session, setSession] = useState<DemoSession>(() => ({
    staff: true,
    volunteer: saved.volunteer || defaultSession.volunteer,
    postman: demoPostmen.includes(saved.postman)
      ? saved.postman
      : defaultSession.postman,
  }));
  const role: Role =
    route[0] === "volunteer" || route[0] === "postman" ? route[0] : "staff";
  const validRole = ["volunteer", "staff", "postman", "guide"].includes(
    route[0],
  );
  function persistRole(value: DemoSession[Role]) {
    let latest = saved;
    try {
      const current = JSON.parse(
        localStorage.getItem("ongi.prototype.session") ?? "null",
      );
      if (current && typeof current === "object")
        latest = { ...saved, ...current };
    } catch {
      /* useStoredState reports storage failures. */
    }
    saveSession({ ...latest, [role]: value });
  }
  function logout() {
    const next = { ...session, [role]: role === "staff" ? false : "" };
    setSession(next);
    persistRole(role === "staff" ? false : "");
  }
  const mailbox =
    route[1] === "letters" && isMailboxId(route[2]) ? route[2] : "all";
  const legacyLetterList =
    mailbox === "records"
      ? "complete"
      : mailbox === "processing"
        ? "needs"
        : undefined;
  const replyMailbox =
    route[1] === "replies" && isReplyMailboxId(route[2]) ? route[2] : "intake";
  return (
    <>
      <div className="global-feedback">
        {processingError && (
          <p className="notice error" role="alert">
            가상 처리 연결 오류: {processingError}{" "}
            <Button onClick={() => data.processing.resume()}>
              가상 처리 다시 연결
            </Button>
          </p>
        )}
        <TaskFeedback
          {...task}
          message={role === "staff" ? task.message : ""}
        />
        {storageWarning && (
          <p role="alert" className="notice error">
            {storageWarning}
          </p>
        )}
        {sessionError && <p role="alert">{sessionError}</p>}
      </div>
      {route[0] === "intake" && apiMode() ? (
        <MvpIntakePage />
      ) : route[0] === "guide" ? (
        <div className="guide-page">
          <Button onClick={() => navigate("staff/folders")}>← 대시보드</Button>
          <DevelopmentGuide />
        </div>
      ) : !validRole ? (
        <main>
          <Empty>
            존재하지 않는 화면입니다.{" "}
            <Button onClick={() => navigate("staff/folders")}>시작 화면</Button>
          </Empty>
        </main>
      ) : (
        <div
          className={
            role === "staff"
              ? "workspace"
              : role === "volunteer"
                ? "role-workspace mobile-app-shell volunteer-app-shell"
                : "role-workspace mobile-app-shell postman-app-shell"
          }
        >
          {role === "staff" && (
            <aside className="sidebar">
              <StaffNavigation
                route={route}
                letters={state.letters}
                replies={state.replies}
                onLogout={logout}
              />
            </aside>
          )}
          <main
            className={
              role === "staff"
                ? "workspace-main"
                : role === "volunteer"
                  ? "role-main mobile-app-main volunteer-app-main"
                  : "role-main mobile-app-main postman-app-main"
            }
          >
            {role === "volunteer" ? (
              <VolunteerPage
                key={session.volunteer}
                name={apiMode() ? "시연 봉사자" : session.volunteer}
              />
            ) : role === "postman" ? (
              <PostmanPage key={session.postman} account={session.postman} />
            ) : route[1] === "folders" ? (
              <IncomingLettersPage
                key="legacy-folders"
                initialView="letters"
                folderId={route[3] === "letters" ? route[2] : undefined}
                letterId={route[3] === "letters" ? route[4] : undefined}
              />
            ) : route[1] === "letters" && isMailboxId(route[2]) ? (
              <IncomingLettersPage
                key={mailbox}
                mailbox={legacyLetterList ? "all" : mailbox}
                initialList={legacyLetterList}
                folderId={route[3] === "folders" ? route[4] : undefined}
                letterId={
                  route[3] === "letters"
                    ? route[4]
                    : route[5] === "letters"
                      ? route[6]
                      : undefined
                }
              />
            ) : route[1] === "meetings" ? (
              <MeetingsPage
                key={route.slice(2).join("/") || "list"}
                mode={route[2] === "completed" ? "completed" : "pending"}
                fromCompletedLetters={
                  route[4] === "from" && route[5] === "records"
                }
                letterId={
                  route[2] === "items"
                    ? route[3]
                    : route[2] === "completed"
                      ? route[3]
                      : undefined
                }
              />
            ) : route[1] === "replies" ? (
              <ReplyReviewPage
                key={replyMailbox}
                mailbox={replyMailbox === "records" ? "review" : replyMailbox}
                initialTab={replyMailbox === "records" ? "complete" : undefined}
                replyId={
                  isReplyMailboxId(route[2])
                    ? route[3] === "items"
                      ? route[4]
                      : undefined
                    : route[2]
                }
              />
            ) : route[1] === "assignments" ? (
              <AssignmentsPage />
            ) : route[1] === "discards" ? (
              <IncomingLettersPage
                key="discards"
                mailbox="all"
                initialList="discarded"
                letterId={route[2] === "letters" ? route[3] : undefined}
              />
            ) : (
              <Empty>
                화면을 찾을 수 없습니다.{" "}
                <Button onClick={() => navigate("staff/folders")}>
                  접수 폴더
                </Button>
              </Empty>
            )}
          </main>
        </div>
      )}
    </>
  );
}
