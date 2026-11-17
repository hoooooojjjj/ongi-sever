<!-- feature: {"id":"dashboard-foundation","title":"대시보드 개발 시작 환경","owner":"대시보드","status":"검증됨","paths":["apps/dashboard/","apps/api/src/dashboard-main.ts","apps/api/src/modules/dashboard/"]} -->

# 대시보드 개발 시작 환경

## 목적

메타데이터의 '검증됨'은 기존 React/Vite 개발 시작 환경·공개 상태 확인·업무 API 기본 차단의 과거 검증 범위입니다. 두 번째 커밋에서 추가하는 공통 UI의 검사 범위는 아래에 별도로 기록하며 전체 프로토타입·실제 인증·업무 API·운영 준비의 검증을 뜻하지 않습니다.

## 현재 가능한 것

- 기존 React·Vite·TypeScript·npm workspace, 키 없이 개발하는 시작 환경과 공개 연결 확인을 유지합니다. 기존 업무 데이터 경로의 차단을 수정하지 않습니다.
- 버튼·입력·카드·모달·접는 필터·문서 뷰어·분석 요약·검토 모드 탭을 공통 컴포넌트로 제공합니다.
- PageEditor는 페이지와 콜백을 받아 파일 추가·교체·삭제·여러 장 편집을 처리합니다. ProcessingStatus는 전달된 OCR/AI 상태·집계·재시도 콜백·피드백만 표시합니다. 두 파일은 fixtures·Repository·업무 훅을 import하거나 호출하지 않습니다.
- PrototypePageEditor가 합성 이미지·품질 시연을 담당하고 PrototypeProcessingPanel이 공개 서비스 조회·재시도를 연결합니다. 다른 공통 UI 일부는 표시용 기능 타입만 import하며 Mock 업무 로직을 실행하지 않습니다.
- PrototypeProvider·StorageRecovery·useIntake·로컬 UI 상태 훅·router를 모듈로 준비했습니다. App과 실제 역할별 페이지에 배치하는 작업은 후속입니다.

## 아직 안 되는 것

이 스냅샷의 시작 화면은 기존 공개 상태·개발 안내 화면입니다. 봉사자·직원·우체부 전체 페이지, 메뉴·전역 스타일 연결, 실제 인증·SMS·업무 API·DB·OCR·AI·발송은 구현 완료로 표시하지 않습니다. 로컬 라우터가 있어도 실제 역할 페이지 진입과 짧은 개발 별칭은 후속 연결이 필요합니다.

useStoredState의 로컬 UI 상태는 탭 간 변경 병합·동시 편집 잠금·공통 저장소 오류 차단을 제공하지 않습니다. 모든 입력은 합성 자료로 시연해야 합니다. 최종 Figma 스타일은 후속이며 새 UI 라이브러리나 의존성을 추가하지 않습니다.

## 관련 코드·API

- `src/shared/ui`: 표시와 이벤트를 담당하는 공통 UI.
- `features/prototype/PrototypeContext.tsx`, `StorageRecovery.tsx`: 공개 서비스 주입·React 구독·저장 오류 시 보호.
- `PrototypePageEditor.tsx`, `PrototypeProcessingPanel.tsx`: Mock 시연과 서비스 업무 연결.
- `src/shared/useStoredState.ts`, `src/app/router.ts`: 로컬 UI 상태와 경로 해석/이동.
- 기존 `src/shared/api/client.ts`와 공개 `/v1/dashboard/status`는 변경하지 않습니다. 화면에서 기존 AI API로 우회하지 않습니다.

세부 범위는 [공통 기반](letter-prototype.md), [비동기 표시](async-processing.md), [서비스 연결](role-data-flow.md), [빠른 확인](review-efficiency.md)을 참조합니다.

## 검증 방법

첫 커밋과 두 번째 대상만 있는 외부 격리 사본에서 대시보드 타입/빌드, 첫 커밋의 4개 테스트와 shared-ui.test.ts·role-data-flow.test.ts를 실행합니다. 공통 UI 검사는 Provider 없는 렌더링, 주입 상태·콜백·피드백, Mock 업무 명령 비실행과 런타임 기능 의존 금지를 확인합니다.

기존 개발 환경의 [과거 검증 기록](../changes/2026-11-10-monorepo-foundation.md)과 [공통 UI 개발 기록](../changes/2026-11-17-shared-ui-boundary.md)의 과거 전체 테스트/브라우저 결과는 이번 중간 스냅샷 검사와 구분합니다. 기존 CRLF 오류가 있는 전체 finish와 실제 외부 시스템 검증은 이번 단계에서 실행하지 않습니다.

## 다음 작업

역할별 기능 페이지를 순서대로 추가하고 마지막 연결 커밋에서 App·메뉴·스타일·역할 진입 경로를 적용합니다. 실제 API/인증·서버 상태 계약과 공통 CI/CRLF 문제는 담당자와 협의합니다. 공통 UI props를 유지하여 이후 Figma 외형을 교체합니다.
