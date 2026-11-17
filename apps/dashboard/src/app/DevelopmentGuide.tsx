import { useEffect, useState } from "react";
import { getDashboardConnection } from "../shared/api/client";
export function DevelopmentGuide() {
  const [connection, setConnection] = useState<
    "loading" | "connected" | "error"
  >("loading");
  useEffect(() => {
    const controller = new AbortController();
    getDashboardConnection(controller.signal)
      .then(() => setConnection("connected"))
      .catch(() => {
        if (!controller.signal.aborted) setConnection("error");
      });
    return () => controller.abort();
  }, []);
  return (
    <main>
      <p className="eyebrow">ONGI · DEVELOPMENT</p>
      <h1>대시보드 개발 안내</h1>
      <p>기존 공개 상태 API와 저장소 문서를 확인하는 개발 안내입니다.</p>
      <section aria-labelledby="connection-title">
        <h2 id="connection-title">실행 상태</h2>
        <p role="status">
          {connection === "loading"
            ? "서버 연결 확인 중…"
            : connection === "connected"
              ? "대시보드 API 연결됨"
              : "서버 연결 확인 필요 · 실행 중인 터미널을 확인하세요."}
        </p>
        <p className="muted">
          실제 직원 인증과 서버 업무 API는 아직 구현되지 않았습니다. 상단 역할
          전환으로 각 업무 화면을 확인할 수 있습니다. 이 연결 확인은 AI·DB 준비
          상태를 뜻하지 않습니다.
        </p>
      </section>
      <section aria-labelledby="guide-title">
        <h2 id="guide-title">다음 작업 전에</h2>
        <p>
          저장소의 README에서 시작해 기능 현황과 Codex 요청 예시를 확인하세요.
        </p>
        {import.meta.env.DEV ? (
          <nav aria-label="개발 문서">
            <a href="/dashboard/guide/START_HERE.html">처음 시작하기</a>
            <a href="/dashboard/guide/generated/FEATURES.html">
              기능별 현재 상태
            </a>
            <a href="/dashboard/guide/CODEX_PROMPTS.html">Codex 요청 예시</a>
          </nav>
        ) : (
          <a href="/docs">API 문서 열기</a>
        )}
      </section>
    </main>
  );
}
