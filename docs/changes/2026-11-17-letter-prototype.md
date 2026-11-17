# 전체 편지 처리 웹 프로토타입

> 문서 정리 시점 안내: 이 문서는 최초 구현과 당시 안내의 이력입니다. 아래의 ‘현재’·배정 확인 표현도 당시 시점을 뜻합니다. 일반 편지는 이후 [자율 선택](2026-11-17-postman-self-selection.md)으로 변경됐고 고위험군의 직원 회의·담당자 결정과 답장 직원 검수는 유지합니다. 현재 동작은 [프로토타입 기능 문서](../features/letter-prototype.md)를 따르며 아래 테스트 수치는 이번에 재실행한 결과가 아닙니다.

이 문서는 최초 구현 기록입니다. 자동 폐기/7일 자동 공개/선택 즉시 배정 설명은 [정책 우선 반영 기록](2026-11-17-prototype-policy-alignment.md)으로 대체되었습니다. 현재 동작은 직원 최종 판단·배정 확인을 거칩니다.

## 달라지는 점

기존 React 시작 화면에서 합성 데이터 기반 세 역할 시연을 시작합니다. 봉사자 업로드·직원 분류/회의·우체부 선택/답장·직원 검수 흐름을 연결했습니다. 기존 안내는 `#/guide`에 보존했습니다. 두 종류 샘플 불러오기, 날짜 진행, 상태 보관과 초기화를 제공합니다.

## 변경 이유·영향 영역

`docs/uiux`의 사용자 제공 PNG 6개를 원본 변경 없이 구역별로 확인했습니다. 정보구조·상태 규칙을 구현하고 임시 노란색 스타일을 사용합니다. 기능은 저장소 서비스와 전이 함수, 역할별 화면, 공통 UI/디자인 토큰으로 나눠 Figma 적용을 준비했습니다.

코드 변경은 `apps/dashboard`에 한정합니다. 백엔드·공통 계약·DB·환경파일·의존성은 변경하지 않습니다. 기존 서버/원격은 유지합니다. 로컬 codex 브랜치 생성은 권한 요청 거절로 실행되지 않았으며 기존 `feature/frontend-prototype`에서 작업했습니다. 사용자 요청에 따라 커밋·푸시는 하지 않았습니다.

## 검증

- 프론트엔드 타입 검사·Vite 빌드 통과.
- 상태 테스트 8개 통과: 업로드 묶기, 중복 불러오기, 선택 충돌, 수정/재제출/통과, 반려, 자동 공개 제외, 수동 판독, 회의 확정, 저장 실패/새로고침.
- 격리된 Chrome에서 실제 DOM 버튼 조작으로 5통 업로드 실패/재시도 → 분류 → 회의/재논의 → 계정별 잠금 → 두 장 답장 → 수정/재제출/통과 → 별도 반려 → 날짜 진행 → 새로고침을 확인했습니다. 390px 화면 가로 넘침 없음. 런타임 예외·외부 HTTP API 호출 없음.
- 캡처는 OS 임시 폴더에만 보관합니다. 사용자가 추가한 PNG는 변경하지 않았습니다.

- 추가 Chrome 검사: 답장 샘플 불러오기·판독 불가 네 항목 직접 평가·일괄 통과·모의 품질 실패·실제 로컬 PNG 파일 선택·두 장 초안 새로고침 유지·초기화·검색 빈 결과 통과. 콘솔 오류와 외부 HTTP API 호출 없음.
- `npm.cmd run finish`: 문서/타입 생성·모듈 경계·전체 타입 검사 통과. 기존 테스트 68개 중 67개 통과, 개발 안내 HTML 검사 1개 실패. 수정하지 않은 `docs/features/{ai-integration,analysis,ocr,platform}.md`의 CRLF 첫 줄을 `scripts/guide.mjs`의 LF 전용 메타데이터 제거식이 처리하지 못합니다. 검사나 공통 스크립트를 변경하지 않았습니다.
- 나머지 검사 별도 실행: `npm.cmd run build --workspaces --if-present`로 API와 대시보드 빌드 통과, `docs:check`·`docs:coverage`·변경 파일 Prettier 검사·`git diff --check` 통과.
- 루트 `npm run build`는 Windows에서 `scripts/build.mjs`의 `spawnSync("npm", ...)`가 ENOENT로 실패합니다. 위 workspace 직접 빌드는 통과합니다. 전체 `format:check`도 수정하지 않은 기존 파일의 CRLF 형식 문제로 실패합니다. 프론트엔드 범위를 지키기 위해 공통 실행 스크립트나 백엔드를 수정하지 않았습니다.

테스트는 합성 공급자와 로컬 테스트 DB를 사용하며 실제 편지·외부 운영 DB·OCR·AI 유료 호출을 하지 않습니다. 테스트 파일명의 SQL/Worker 검증은 기존 로컬 합성 테스트입니다.

### 생성한 파일

`apps/dashboard/src/` 기준:

```text
app/DevelopmentGuide.tsx
app/router.ts
features/prototype/model.ts
features/prototype/fixtures.ts
features/prototype/transitions.ts
features/prototype/repository.ts
features/prototype/PrototypeContext.tsx
features/volunteer/VolunteerPage.tsx
features/incoming-letters/IncomingLettersPage.tsx
features/meetings/MeetingsPage.tsx
features/postman/PostmanPage.tsx
features/reply-review/ReplyReviewPage.tsx
shared/useStoredState.ts
shared/ui/Primitives.tsx
shared/ui/PageEditor.tsx
shared/ui/DocumentViewer.tsx
```

검증 파일은 `apps/dashboard/test/{prototype.test.ts,browser-helpers.mjs,browser-smoke.mjs,browser-details.mjs}`입니다. 신규 문서는 `docs/features/letter-prototype.md`와 이 변경 기록입니다.

### 수정한 파일

`apps/dashboard/src/app/{App.tsx,styles.css}`, 두 기존 기능 폴더의 `README.md`, 루트 `README.md`, `docs/START_HERE.md`, `docs/features/{dashboard-foundation,incoming-letters,reply-review}.md`를 수정했습니다. `docs/generated/{FEATURES,WORKSPACE}.md`는 생성기로 갱신했습니다. 기존 `main.tsx`·상태 API 클라이언트·백엔드·공유 API 계약은 Git 기준 내용 변화가 없습니다. 사용자 제공 `docs/uiux/*.png`는 원본 그대로입니다.

## 미완료·후속 작업

실제 인증·서버 저장·운영 AI/OCR·가이드·알림·발송과 Figma 최종 디자인은 후속입니다. PNG의 앱 촬영은 웹 파일 등록/모의 품질 검사로 대체했습니다. Web Locks 미지원 브라우저는 한 탭으로 시연합니다. 페이지 순서 변경과 정밀 스타일은 미구현입니다.
