# 대시보드 화면 작업

루트 AGENTS.md와 docs/START_HERE.md, docs/ARCHITECTURE.md, 해당 기능 문서를 먼저 읽는다.

- React+Vite+TypeScript를 유지한다. 서버 기능·DB·공급자 호출을 화면에 구현하지 않는다.
- 고민 편지는 features/incoming-letters, 답장 검수는 features/reply-review에서 개발한다. 공통 UI/API 호출만 shared로 옮긴다.
- UI 예시 데이터는 합성 데이터라고 표시한다. AI 신뢰도 예시 수치나 모의 목록을 실제 결과로 표시하지 않는다.
- 기본 개발: 루트 npm run dev:dashboard. 기본 모드는 Mock이며 실제 업무는 명시적 MVP 모드와 공개 API origin으로 연결한다. 실제 직원 로그인은 후속이다.
- 브라우저는 /v1/dashboard를 사용한다. 서비스 키·기존 X-API-Key를 화면에 넣거나 기존 AI API로 우회하지 않는다.
- 관련 기능 문서·변경 기록 갱신 → npm run finish → 브라우저에서 로딩·오류·화면 확인을 수행한다.
