# 온기 Codex 협업 규칙

## 작업 전에

- 루트 README → docs/START_HERE.md → docs/generated/FEATURES.md → 관련 docs/features 문서를 읽는다. 변경 전 git status를 확인하고 다른 사람의 변경을 보존한다.
- 이 저장소가 작업 루트다. 개발자별 절대 경로에 의존하지 않는다. Node 22.12 이상·npm workspaces·단일 lockfile을 유지한다.
- 사용자 요청 범위가 우선이다. 대시보드 실제 기능과 직원 로그인은 기반 세팅만으로 완료됐다고 말하지 않는다.

## 경계

- 대시보드 담당: apps/dashboard와 apps/api/src/modules/dashboard. AI 담당: apps/api/src/modules/ai. 공통 계약·설정·DB 변경은 영향을 PR에 적는다.
- 대시보드에서 AI 내부·공급자·저장소를 직접 import하지 않는다. 서버는 modules/ai/index의 Gateway, 화면은 대시보드 API와 @ongi/contracts를 사용한다.
- 기본 개발은 npm run dev:dashboard. 실제 AI·Supabase가 필요한 경우에만 dev:api/dev:full을 사용한다. 기존 .env·평가 자료를 덮어쓰거나 출력하지 않는다.
- 직원 로그인·권한이 준비되기 전 업무 데이터 경로의 기본 차단을 우회하지 않는다. 서버 비밀키를 VITE_ 또는 화면에 넣지 않는다.

## 구현·문서·검증

- 기능별 폴더에서 작업하고 중복된 구현 대신 공통 계약을 사용한다. 기존 HTTP API 호환성을 보존한다.
- 기능 변경과 함께 해당 docs/features 설명·상태·미완료 사항·검증 방법과 docs/changes 기록을 갱신한다. 새 기능은 템플릿으로 등록하고 code paths를 연결한다.
- 코드·기획·이미지의 예시를 실제 완료 기능이나 확정 정책으로 취급하지 않는다. 실제 분석 가이드 미등록 상태와 AI 추천·직원 확정을 구분한다.
- 생성된 docs/generated, docs/openapi.json, contracts generated 파일은 직접 편집하지 않는다. npm run docs:sync로 갱신한다.
- 완료 전 npm run finish를 실행한다. 실패 원인을 고치고 검사 삭제로 우회하지 않는다. 화면 변경은 브라우저에서도 확인한다. 실제 외부 호출·합성 테스트·미실시 검증을 구분한다.
- 비개발자가 이해할 수 있게 달라진 점·확인 방법·아직 안 되는 점·다음 작업을 설명한다.

## Git·정책

- 작업별 codex/ 브랜치와 PR을 사용한다. 명시적으로 요청받지 않은 원격 push·PR 게시·병합·배포·원격 SQL 적용은 하지 않는다. 로컬 작업과 원격 설정을 구분한다.
- 개인정보·편지·키는 공개 코드·로그·테스트 자료에 넣지 않는다. 실제 판정 기준이 없으면 임의로 만들지 않는다.
- 사람인 직원이 최종 판단한다. AI 답장 대필·자동 폐기·승인·발송은 기본 범위가 아니다. 자세한 제품 맥락은 docs/product/PRD_ANALYSIS.md에 있다.

## 승인된 MVP 예외 (2026-11-18)

사용자가 인증 생략을 명시적으로 요청했다. 전체 서버의 `MVP_ENABLED=true`에서 `/v1/dashboard/mvp/*`만 인증 없는 공유 테스트 공간으로 연다. 시연 참여자는 인증/권한 보장이 아니다. 기존 OCR·분석 API의 X-API-Key는 유지하고 화면에 전달하지 않는다. 기본 개발/비활성 모드는 기존 차단을 유지한다. 업무 사진·텍스트·결과는 자동 삭제하지 않으며 기존 OCR 임시 작업과 분리한다. 원격 DB 적용·push·배포는 실행하지 않는다.

## 배포 설정 변경

환경변수·공개 API origin·역할 링크·DB 변경은 docs/DEPLOYMENT*.md와 deployment/env-contract.json을 함께 확인한다. 기본은 로컬 커밋까지만이며 push·DB 적용·실제 배포를 실행하지 않는다. 토큰을 코드/로그에 넣지 않는다.
