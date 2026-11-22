# 2026-11-23 봉사자 앱(`/dashboard/upload/`) 전체 흐름(V-01 ~ V-07) 개편

## 달라진 점

- **공통 카메라 보강 (`apps/dashboard/src/shared/camera/`)**:
  - V-02-2(및 1장 이상 촬영 중) `✕` 클릭 시 **이어 찍기 취소 확인 팝업**(`지금까지 찍은 N장 저장` / `계속 이어 찍기` / `저장하지 않고 나가기`) 추가
  - V-03 같은 편지 **3회 연속 실패 시 `촬영 도움말 보기`** 링크 및 촬영 팁 시트 노출
  - 서버/외부 설정 주입용 `CameraQualityConfig` (`live`, `capture`, `quad`) 인터페이스 지원
- **봉사자 화면 흐름 분리 (`apps/dashboard/src/features/volunteer/`)**:
  - **V-01 홈 (`VolunteerPage.tsx`)**: `사본은 기기(앨범)에 저장되지 않아요`까지만 노출하도록 단순화하고, 미전송 목록이 있을 때 V-04 복구 배너 제공
  - **V-04 촬영 목록 (`VolunteerReviewList.tsx`)**: 3열 썸네일 그리드, 노란 번호 배지, `×` 통째 삭제, 복수 장 편지에만 `N장 분량` 배지, `+ 더 찍기` 타일, `N통 한 번에 보내기`
  - **암호화 임시 저장 (`draftStorage.ts`)**: IndexedDB + Web Crypto AES-GCM(256-bit, non-extractable key)으로 미전송 목록을 보관하고 전송 성공 시 즉시 삭제
  - **V-06 전송 중 (`VolunteerSendingView.tsx`)**: 로딩 스피너 + `beforeunload`/`popstate` 뒤로가기·앱 종료 경고, 실패 시 `전송하지 못했어요 · 다시 보내기` 팝업(목록 유지)
  - **V-07 전송 완료 (`VolunteerCompleteView.tsx`)**: 편지 고유 코드 노출 삭제, 묶음명(`YY.MM.DD.(요일).HH:mm.지역`)과 통 수만 표시, `처음으로` 클릭 시 지역 유지 및 수거 일시 현재 시각으로 초기화

## 검증

- `node --import tsx --test apps/dashboard/test/camera-analysis.test.ts apps/dashboard/test/camera-quad.test.ts apps/dashboard/test/volunteer-flow.test.ts`: 20개 통과
- `npm run format && npm run docs:sync && npm run typecheck && npm run build && npm run docs:check && npm run docs:coverage && npm run format:check` 전체 통과
