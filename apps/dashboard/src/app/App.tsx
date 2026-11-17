import { apiMode } from "../features/prototype/api-mode";
import { MvpIntakePage } from "../features/prototype/MvpIntakePage";
import { useState } from "react";
import type { FormEvent } from "react";
import {
  PrototypeProvider,
  usePrototype,
  useTask,
} from "../features/prototype/PrototypeContext";
import { demoPostmen } from "../features/prototype/fixtures";
import {
  mailboxPath,
  isMailboxId,
} from "../features/incoming-letters/mailboxes";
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
import {
  Button,
  Card,
  Empty,
  Field,
  Modal,
  TaskFeedback,
  dateLabel,
} from "../shared/ui/Primitives";
import { enterRole, roleEntries, navigate, useRoute } from "./router";
import { DevelopmentGuide } from "./DevelopmentGuide";
interface DemoSession {
  staff: boolean;
  volunteer: string;
  postman: string;
}
const blankSession: DemoSession = { staff: false, volunteer: "", postman: "" };
const roleNames: Record<Role, string> = {
  volunteer: "봉사자",
  staff: "온기 직원",
  postman: "온기우체부",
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
    blankSession,
  );
  const [session, setSession] = useState<DemoSession>(saved);
  const [reset, setReset] = useState(false);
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
  function login(value: string, remember: boolean) {
    const next = { ...session, [role]: role === "staff" ? true : value };
    setSession(next);
    persistRole(remember ? next[role] : role === "staff" ? false : "");
  }
  function logout() {
    const next = { ...session, [role]: role === "staff" ? false : "" };
    setSession(next);
    persistRole(role === "staff" ? false : "");
  }
  const authenticated = apiMode()
    ? role !== "postman" || demoPostmen.includes(session.postman)
    : role === "staff"
      ? session.staff
      : !!session[role];
  const mailbox =
    route[1] === "letters" && isMailboxId(route[2]) ? route[2] : "all";
  return (
    <>
      <div className="demo-banner">
        <strong>온기종기 · 기능형 프로토타입</strong>
        <span>
          {apiMode()
            ? "공유 MVP · 실제 OCR/AI · 인증 없음 · 직원 최종 결정"
            : "모든 편지·OCR·AI 결과는 합성 데이터 · 실제 인증 아님"}
        </span>
        {apiMode() && role === "staff" && (
          <a href="/dashboard/#/intake">간단 편지 접수</a>
        )}
        {(!apiMode() || role === "staff") && (
          <label>
            시연 역할{" "}
            <select
              aria-label="시연 역할 전환"
              value={role}
              onChange={(e) => enterRole(e.target.value as Role)}
            >
              {Object.entries(roleNames).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <details className="demo-tools" hidden={apiMode()}>
        <summary>시연 도구</summary>
        <div className="demo-toolbar">
          <span>시연 시간 {dateLabel(state.now)}</span>
          <Button
            disabled={task.busy}
            onClick={() => {
              void task.run(
                () => data.demo.advanceTime(1),
                "시연 시간을 하루 진행했습니다.",
              );
            }}
          >
            ＋1일
          </Button>
          <Button
            disabled={task.busy}
            onClick={() => {
              void task.run(
                () => data.demo.advanceTime(7),
                "시연 시간을 7일 진행했습니다. 검토 기한만 갱신하며 자동 분류·공개하지 않습니다.",
              );
            }}
          >
            ＋7일 · 검토 기한 시연
          </Button>
          <Button onClick={() => setReset(true)}>시연 데이터 초기화</Button>
          <Button
            disabled={task.busy || state.imports.includes("letters")}
            onClick={() => {
              void task.run(
                () => data.demo.importLetters(),
                "개발 도구로 합성 편지 5통을 생성했습니다.",
              );
            }}
          >
            합성 접수 5통 생성
          </Button>
          <Button
            disabled={task.busy || state.imports.includes("replies")}
            onClick={() => {
              void task.run(
                () => data.demo.importReplies(),
                "개발 도구로 합성 답장 4통을 생성했습니다.",
              );
            }}
          >
            합성 답장 4통 생성
          </Button>
          {Object.entries(roleNames).map(([id, label]) => (
            <a
              key={id}
              href={roleEntries[id as Role]}
              target="_blank"
              rel="noreferrer"
            >
              {label} 새 탭
            </a>
          ))}
          <a href="/dashboard/#/guide">개발 안내</a>
        </div>
      </details>
      <div className="global-feedback">
        {processingError && (
          <p className="notice error" role="alert">
            가상 처리 연결 오류: {processingError}{" "}
            <Button onClick={() => data.processing.resume()}>
              가상 처리 다시 연결
            </Button>
          </p>
        )}
        <TaskFeedback {...task} />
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
          <Button onClick={() => navigate("staff/folders")}>
            ← 프로토타입
          </Button>
          <DevelopmentGuide />
        </div>
      ) : !validRole ? (
        <main>
          <Empty>
            존재하지 않는 화면입니다.{" "}
            <Button onClick={() => navigate("staff/folders")}>시작 화면</Button>
          </Empty>
        </main>
      ) : !authenticated ? (
        apiMode() ? (
          <main className="mobile-frame">
            <h1>테스트 우체부 선택</h1>
            <p>인증 없이 시연용 우체부를 선택합니다.</p>
            {demoPostmen.map((name) => (
              <Button key={name} onClick={() => login(name, false)}>
                {name}
              </Button>
            ))}
          </main>
        ) : (
          <DemoLogin key={role} role={role} onLogin={login} />
        )
      ) : (
        <div className={role === "staff" ? "workspace" : "role-workspace"}>
          {role === "staff" ? (
            <aside className="sidebar">
              <a className="brand" href={`#/${mailboxPath("all")}`}>
                <span className="brand-symbol">✉</span> 온기 관리자
              </a>
              <StaffNavigation
                route={route}
                letters={state.letters}
                replies={state.replies}
              />
              <div className="sidebar-footer">
                <strong>시연 직원</strong>
                <small>실제 로그인·권한 없음</small>
                <Button onClick={logout}>로그아웃</Button>
              </div>
            </aside>
          ) : (
            <div className="role-header">
              <a className="brand" href={`#/${role}/home`}>
                ✉ 온기종기
              </a>
              <div className="row">
                {role === "postman" && (
                  <label>
                    시연 계정{" "}
                    <select
                      aria-label="우체부 계정 전환"
                      value={session.postman}
                      onChange={(e) => {
                        const next = { ...session, postman: e.target.value };
                        setSession(next);
                        persistRole(e.target.value);
                      }}
                    >
                      {demoPostmen.map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                )}
                <Button onClick={logout}>로그아웃</Button>
              </div>
            </div>
          )}
          <main className={role === "staff" ? "workspace-main" : "role-main"}>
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
                initialView="folders"
                folderId={route[2]}
                letterId={route[3] === "letters" ? route[4] : undefined}
              />
            ) : route[1] === "letters" && isMailboxId(route[2]) ? (
              <IncomingLettersPage
                key={mailbox}
                mailbox={mailbox}
                folderId={route[3] === "folders" ? route[4] : undefined}
                letterId={route[5] === "letters" ? route[6] : undefined}
              />
            ) : route[1] === "meetings" ? (
              <MeetingsPage />
            ) : route[1] === "replies" ? (
              <ReplyReviewPage
                key={isReplyMailboxId(route[2]) ? route[2] : "intake"}
                mailbox={isReplyMailboxId(route[2]) ? route[2] : "intake"}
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
              <IncomingLettersPage key="records" mailbox="records" />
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
      {reset && (
        <Modal
          title="시연 데이터를 초기화할까요?"
          onClose={() => {
            if (!task.busy) setReset(false);
          }}
        >
          <p>
            이 브라우저의 합성 편지·답장·회의 기록과 등록 초안을 지우고 최초
            샘플로 돌아갑니다.
          </p>
          <TaskFeedback {...task} />
          <Button
            variant="danger"
            disabled={task.busy}
            onClick={async () => {
              if (
                await task.run(
                  () => data.demo.reset(),
                  "시연 데이터를 초기 상태로 되돌렸습니다.",
                )
              ) {
                try {
                  localStorage.removeItem("ongi.prototype.volunteer-draft");
                  localStorage.removeItem("ongi.prototype.reply-drafts");
                } catch {
                  /* Repository reports unavailable storage. */
                }
                setReset(false);
                navigate("staff/folders");
              }
            }}
          >
            초기화 확인
          </Button>
        </Modal>
      )}
    </>
  );
}
function DemoLogin({
  role,
  onLogin,
}: {
  role: Role;
  onLogin: (value: string, remember: boolean) => void;
}) {
  const [name, setName] = useState("시연 봉사자");
  const [account, setAccount] = useState(demoPostmen[0]);
  const [remember, setRemember] = useState(true);
  const [verified, setVerified] = useState(false);
  function submit(e: FormEvent) {
    e.preventDefault();
    onLogin(role === "volunteer" ? name.trim() : account, remember);
  }
  return (
    <main className="login-wrap">
      <Card>
        <p className="eyebrow">
          {role === "staff" ? "W-01" : role === "volunteer" ? "V-00" : "P-00"} ·
          DEMO
        </p>
        <h1>
          {roleNames[role]}
          <br />
          시연용 로그인
        </h1>
        <p className="notice">
          실제 인증 기능이 아닙니다. 가상 정보만 입력하세요. 비밀번호·휴대폰
          번호는 저장하거나 전송하지 않습니다.
        </p>
        <form onSubmit={submit}>
          {role === "staff" ? (
            <>
              <Field label="시연 이메일">
                <input
                  type="email"
                  defaultValue="demo@example.test"
                  autoComplete="off"
                  required
                />
              </Field>
              <Field label="시연 비밀번호">
                <input
                  type="password"
                  defaultValue="demo-only"
                  autoComplete="off"
                  required
                />
              </Field>
            </>
          ) : role === "volunteer" ? (
            <>
              <Field label="봉사자 시연 이름">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  maxLength={30}
                />
              </Field>
              <Field label="휴대폰 번호 UI (가상 정보)">
                <input
                  type="tel"
                  placeholder="시연용 번호만 입력"
                  autoComplete="off"
                />
              </Field>
              <Button onClick={() => setVerified(true)}>시연용 인증</Button>
              {verified && (
                <p role="status">시연 인증 완료 · SMS를 발송하지 않았습니다.</p>
              )}
            </>
          ) : (
            <Field label="가상 계정 선택">
              <select
                value={account}
                onChange={(e) => setAccount(e.target.value)}
              >
                {demoPostmen.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </Field>
          )}
          <label className="check">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />
            시연 로그인 상태 유지
          </label>
          <Button
            type="submit"
            variant="primary"
            disabled={role === "volunteer" && (!verified || !name.trim())}
          >
            시연용 로그인
          </Button>
        </form>
      </Card>
    </main>
  );
}
