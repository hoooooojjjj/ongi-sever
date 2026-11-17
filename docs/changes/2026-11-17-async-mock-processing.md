# 비동기 접수·OCR·AI 상태와 실시간 대시보드

> 첫 커밋 범위 안내: 아래 본문은 기능별 커밋 분할 전 전체 작업 사본에서 작성한 과거 개발 기록입니다. 이번 스냅샷에는 공통 모델·업무 전이·Mock 저장/처리·서비스와 단위 테스트 4개 파일만 포함합니다. Provider·복구 화면·역할별 화면·라우팅·브라우저 테스트는 후속 커밋입니다. 아래 과거 테스트 수치와 화면 동작은 이번 중간 스냅샷의 검증 결과로 해석하지 않습니다. 현재 범위와 실행 방법은 [공통 기반 기능 문서](../features/letter-prototype.md)를 따릅니다. 이번 스냅샷에 없는 과거 기록 링크는 파일명으로 표시하며 최종 원문은 원본 작업 폴더와 비공개 백업에 보존합니다.

<!-- stage1-verification -->

이번 첫 커밋 준비 검증: HEAD와 대상 29개만 배치한 외부 격리 사본에서 대시보드 타입 검사·Vite 빌드, 단위 테스트 4개 파일 37개, 모듈 경계·생성 문서 최신 상태·대상 텍스트 28개 형식 검사가 통과했습니다. 기능 문서 11개·등록 경로 48개에 누락 경로·깨진 로컬 링크·소유권 오류가 없으며 후속 미추적 파일은 사본에 없습니다. 브라우저·실제 API·DB·OCR·AI·루트 finish는 실행하지 않았습니다.

<!-- stage1-history-start -->

> 문서 정리 시점 안내: 본문의 샘플 불러오기/작업 생성 설명은 당시 구현입니다. 이후 역할 연결 (`2026-11-17-role-data-flow.md`, follow-up record)에서 직원 불러오기는 이미 제출된 데이터 조회로 바뀌었고 샘플 생성은 시연 도구로 분리했습니다. 현재 서비스/복구 연결은 [비동기 처리 기능 문서](../features/async-processing.md)를 따릅니다. 아래 검증은 당시 실행 결과입니다.

## 달라지는 점

편지·답장·수정본은 접수 직후 고유 ID와 사본으로 대시보드에 나타납니다. OCR/AI 상태를 직원 업무 상태와 분리하고, 예정 시각에 따라 합성 텍스트·추천·근거를 차례로 표시합니다. 두 샘플 불러오기 버튼도 같은 대기 작업 생성 함수를 사용합니다.

신규 OCR 상태는 pending/processing/completed/failed/unreadable, AI 상태는 pending/processing/completed/failed/skipped입니다. 작업 ID·입력 버전·시작/완료 예정 시각·시도 차수를 보관합니다. 신뢰도는 PRD 정책에 따라 null/미제공을 유지합니다. AI 완료로 폐기·배정·승인·수정 요청·반려·발송하지 않습니다.

## 변경 이유·영향 영역

- 신규 코드: `features/prototype/{processing-model.ts,processing.ts,mock-processing-service.ts}`, `shared/ui/ProcessingStatus.tsx`.
- 기존 데이터/저장 연결: `model.ts`, `fixtures.ts`, `transitions.ts`, `migrations.ts`, `repository.ts`, `PrototypeContext.tsx`. 저장 형식 1/2 → 3으로 이전하며 기존 ID·사본·직원 결정·회의·답장 이력을 유지합니다.
- 기존 화면: `IncomingLettersPage.tsx`, `ReplyReviewPage.tsx`, `PostmanPage.tsx`, `app/{App.tsx,styles.css}`, `shared/ui/DocumentViewer.tsx`. 단계·실시간 집계·재시도·직접 확인을 표시하고 AI 항목과 직원 피드백을 분리했습니다.
- 신규 검사: `test/processing.test.ts`, `test/browser-processing.mjs`. 기존 상태/브라우저 테스트는 비동기 완료 조회와 직접 평가 조건에 맞춰 갱신했습니다.
- 기능 문서·README·생성 목록을 갱신합니다. 백엔드·서버 API·DB·환경파일·의존성·사용자 PNG는 변경하지 않습니다. 현재 `codex/frontend-prototype`을 유지하며 Git 브랜치 생성/전환·commit/push/reset은 실행하지 않습니다.

Mock 작업 서비스만 타이머를 소유합니다. 조회와 이벤트 구독은 작업을 다시 실행하지 않으며 향후 polling/SSE/WebSocket 어댑터의 연결 지점입니다. 실제 엔드포인트는 정의하지 않았습니다. 자세한 구조·시연 방법은 [기능 설명](../features/async-processing.md)에 있습니다.

## 검증

- 상태·Mock 서비스 테스트 18개 통과. 가짜 시계로 즉시 접수·독립 단계·오류/생략·재시도·새로고침 복원·초기화·저장 실패·중복/구버전/오래된 응답을 검사합니다.
- 새 비동기 Chrome 시연 통과: 봉사자 5통 즉시 접수, 두 직원 탭 실시간 집계, 열린 상세에서 OCR 텍스트/AI 결과 도착, 탭·메모 유지, 새로고침 작업 ID 유지, 판독 불가 수동 분류, OCR/AI 재시도, 우체부 답장 비동기 접수와 직원 최종 통과.
- 기존 Chrome 전체 역할 흐름과 상세 회귀 검사 통과: 회의·배정·수정 요청·재제출·반려·버전 이력·파일 등록·초안/초기화·모바일 표시 유지.
- 프론트엔드 타입 검사·Vite 빌드 통과. 모든 OCR/AI 결과는 합성이고 브라우저 시연의 외부 HTTP API 요청·콘솔 오류는 없습니다.
- `npm.cmd run finish`: 문서/공유 타입 생성·모듈 경계·전체 타입 검사 통과, 기존 저장소 테스트 68개 중 67개 통과. 공통 안내 생성기의 기존 Windows CRLF 처리 문제로 안내 HTML 검사 1개가 실패합니다. 검사를 제거하거나 공통 스크립트/백엔드를 변경하지 않았습니다.
- 생성 문서 최신 상태·기능 문서 연결·변경 파일 형식·`git diff --check` 통과. 실제 AI/OCR/운영 DB 호출은 없으며, 전체 저장소 검사의 SQL/Worker 검증은 기존 로컬 합성 테스트입니다.
- 사용자 PNG 6개의 SHA-256이 시작 시점과 모두 일치합니다. 백엔드·공유 API 계약·공통 스크립트·환경파일·의존성에는 Git 기준 내용 변화가 없습니다.

## 미완료·후속 작업

실제 서버 작업·SSE/WebSocket·네트워크 polling·인증/객체 권한·실제 OCR/AI·운영 DB·검증된 신뢰도는 연결하지 않았습니다. 브라우저가 닫혀 있으면 Mock 코드는 실행되지 않고 재진입 시 예정 시각으로 복원합니다. 실서버 재연결·네트워크 오류·여러 기기 동시성은 실제 계약 연결 후 검증합니다.
