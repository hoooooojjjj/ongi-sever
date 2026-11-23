<!-- feature: {"id":"dashboard-foundation","title":"대시보드 개발 시작 환경","owner":"대시보드","status":"검증됨","paths":["apps/dashboard/","apps/api/src/dashboard-main.ts","apps/api/src/modules/dashboard/"]} -->

# 대시보드 개발 시작 환경

## 목적

비개발자 팀원이 화면 개발을 시작할 수 있는 환경을 제공합니다.

메타데이터의 **검증됨은 개발 시작 환경에 한정**합니다. React/Vite 실행·정적 연결 확인·업무 API 기본 차단·SPA 경로와 문서 접근의 과거 검증을 뜻하며, 최신 프로토타입 전체·실제 인증/API·운영 준비가 검증됐다는 뜻이 아닙니다. `paths`는 담당 범위이며 모든 하위 기능의 완료 선언이 아닙니다. 분류·답장·비동기 처리·역할 연결은 각각의 기능 문서에서 계속 **개발 중**으로 관리합니다.

## 현재 가능한 것

공통 `PageEditor`와 `ProcessingStatus`는 전달된 페이지·상태·표시 영역·콜백을 렌더링하며 Mock fixture나 업무 서비스에 직접 의존하지 않습니다. 샘플/모의 품질 선택과 서비스 재시도는 기능 영역의 `PrototypePageEditor`, `PrototypeProcessingPanel`로 분리했습니다. 기존 DOM 배치·CSS와 파일 등록/교체/삭제·상태/재시도 UI는 유지합니다. 공통 편집기의 파일 읽기·로딩·선택 같은 UI 상태는 계속 컴포넌트 내부에서 관리합니다.

화면은 [공통 서비스](role-data-flow.md)에서 snapshot/상태·오류를 구독하며 시연 도구도 서비스 메서드에 연결합니다. Provider의 기본 Mock 구성과 외부 서비스 주입을 분리했고 Repository 객체를 화면에 노출하지 않습니다. 기존 화면·인증 차단·연결 확인 경로는 유지합니다.

직원의 두 검토 대기에 공통 `ReviewModeTabs`와 사본/근거 확인 카드를 연결했습니다. 기존 공통 UI와 토큰을 유지하며 탭의 두 건수로 중복 통계를 줄였습니다. 검토 방식과 적격 검증은 [빠른 확인·정밀 검토](review-efficiency.md)에 분리합니다.

직원 메뉴는 고민 편지 접수·분류 네 개, 고위험군 회의, 답장 접수·검수 네 개의 [업무별 구조](staff-workflows.md)입니다. 기본 경로는 `#/staff/letters/all`이며 이전 폴더/상세/추가 목록 주소를 유지합니다. 원 편지/답장 각각의 공통 데이터로 배지와 목록을 갱신합니다. 조회 전용 우체부 선택 현황은 전달 현황에서 접근합니다. 시연 시간·초기화는 접힌 시연 도구, 세부 조건은 공통 상세 필터로 옮겼습니다. 목록은 공통 분석 요약과 3~4개 통계를 사용하며 전체 세부 정보는 기존 상세에서 확인합니다.

React 시작 화면, 정적 API 연결 확인, 로컬 문서 링크, 개발용 NestJS 실행과 업무 경로 기본 차단을 제공합니다.

기본 `/dashboard/`는 직원 화면, `/dashboard/upload/`와 `/dashboard/postman/`은 각각 봉사자·우체부 모바일형 화면입니다. 기존 해시 주소를 유지하고 역할 전환은 진입 경로도 바꿉니다. Vite의 `/upload`, `/postman` 별칭은 해당 경로로 이동합니다. 기존 백엔드 SPA 제공 범위를 유지하고 Vercel용 짧은 별칭과 배포 설정을 추가했으며 실제 클라우드 적용은 후속입니다. 시연 로그인 유지 값은 다른 역할의 저장값을 지우지 않게 병합합니다. 기존 시작 안내·정적 연결 확인은 `#/guide`, 공통 UI/토큰은 `src/shared/ui`, `src/app/styles.css`에 있습니다. [공유 데이터·검증](role-data-flow.md)을 참조하세요.

일반 편지는 우체부가 즉시 선택하며 직원은 선택 현황을 조회합니다. 고위험군 담당자는 회의에서 결정하고 시간 진행은 검토 기한 시연을 유지합니다. AI 추천·기한 경과만으로 분류·배정·승인·발송을 확정하지 않습니다. 이는 `codex/frontend-prototype`에서 개발한 당시 범위입니다. 현재 브랜치와 로컬 변경은 git status로 확인합니다.

Mock 작업 서비스는 Provider 수명에 연결해 화면 이동과 무관하게 진행하며, 서비스 구독으로 사이드바와 열린 화면을 갱신합니다. 저장소 읽기/마이그레이션/저장 오류 시 업무 화면과 가상 처리를 차단하고 `StorageRecovery`의 재읽기·명시적 초기화를 제공합니다. 공통 OCR/AI 상태 뱃지·집계·재시도는 [비동기 처리](async-processing.md)에 등록했습니다. 이미지 뷰어는 작업 갱신 시 텍스트 탭/페이지를 초기화하지 않습니다.

## 아직 안 되는 것

실제 직원 로그인·계정·권한은 없습니다. 기본 Mock의 결정은 브라우저 합성 상태에 반영하고, 별도 MVP 모드는 서버에 업무 상태를 저장합니다. 시연 참여자 선택은 실제 인증이 아닙니다. 연결됨은 AI/DB 준비 완료가 아닙니다.

## 관련 코드·API

- `apps/dashboard/`
- `apps/api/src/dashboard-main.ts`
- `apps/api/src/modules/dashboard/`
- `GET /v1/dashboard/status`: 공개 정적 연결 확인

## 검증 방법

기반의 과거 검증은 [모노레포 기반 기록](../changes/2026-11-10-monorepo-foundation.md)에 있습니다. 기본 개발 브라우저의 연결 상태·안내 링크와 정적 상태 API, 인증 미구현 업무 경로 차단, API 404/SPA 분리, 빌드 산출물의 임시 HTTP 제공을 확인한 범위입니다. 이는 실제 운영 배포·직원 인증·OCR/AI 품질 검증이 아닙니다.

프로토타입 검증은 [프로토타입 검증 범위](letter-prototype.md#검증-방법)와 각 변경 기록으로 구분합니다. 역할 연결 시점의 33개 검사는 당시 부분 집합이며 최신 공통 UI 분리 기록에는 전체 83개와 격리 브라우저·별도 대시보드 빌드 결과가 있습니다. 이전 `finish`는 안내 HTML의 CRLF 문제로 67/68에서 실패했으므로 전체 검사 통과로 표시하지 않습니다.

이번 문서 정리는 기능 테스트·브라우저·빌드·`finish`를 재실행하지 않습니다. 실행한 문서 전용 검사와 남은 제한은 [문서 정리 기록](../changes/2026-11-17-frontend-docs-alignment.md)에 별도로 기록합니다.

## 다음 작업

Figma 외형을 공통 UI와 토큰에 적용합니다. 실제 업무 API 연결 전 직원 인증·권한 정책과 검증된 업무 계약 구현이 필요합니다.

## 2026-11-18 공유 MVP 연결

명시적 MVP 모드의 실제 서버 연결을 추가했습니다. 기존 Mock/AI 테스트 계약과 구분하며 [업무 서버 기능](mvp-backend.md)과 [설정·보관·제한](../MVP_BACKEND.md)을 참고하세요. 원격 DB 적용과 외부 호출은 별도 검증입니다.

## 분리 배포 준비

Vercel·Railway·Supabase 공유 환경용 설정과 문서·검사 코드를 추가했습니다. `full` workflow는 Railway가 GitHub `main`에서 준비한 같은 커밋을 확인한 뒤에만 이 화면을 Vercel 운영으로 승격합니다. Railway watch path가 동일 소스 재업로드를 생략할 때도 화면 배포가 불필요하게 대기하지 않습니다. 실제 클라우드/실기기 확인은 별도 범위입니다. [최초 설정](../DEPLOYMENT_TOMORROW.md)과 [수정·복구](../DEPLOYMENT.md)를 참고하세요. 기존 로컬/Mock 실행도 유지합니다.

## 2026-11-23 봉사자·우체부 공통 모바일 앱웹 최상위 레이어

- `App.tsx`와 `styles.css`에 공통 모바일 앱웹 최상위 래퍼(`mobile-app-shell` / `mobile-app-main`)를 적용해 `/dashboard/upload/`와 `/dashboard/postman/` 모두 `100dvh`·`env(safe-area-inset-*)`·스마트폰 풀폭 / PC `440px` 중앙 프레임으로 동작합니다.
- 모바일 앱웹(`volunteer`, `postman`)에서는 상단 전역 성공 토스트(`TaskFeedback`의 `message`)를 숨겨 각 화면 전용 모달·뷰와 중복되지 않게 정리했습니다.
- 우체부 P-07 답장 확인·보내기 전체 화면(`.postman-p07`, `.p07-grid`, `.p07-add-tile`, `.p07-delete-btn`), 장 탭 크게 보기 레이아웃, P-08 보내기 완료 화면(`.postman-p08`, 축하 애니메이션·요약 필) 스타일을 `styles.css`에 추가했습니다.
- **검증**: `npm run typecheck`, `npm run build`, `npm run docs:coverage:strict`, `npm run format:check` 통과.
