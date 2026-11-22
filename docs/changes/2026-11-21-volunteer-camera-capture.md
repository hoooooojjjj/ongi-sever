# 2026-11-21 `/dashboard/upload/` 모바일 앱웹 반응형 및 웹 내장 카메라 촬영 구현

## 달라진 점

- **최상위 모바일 앱웹 반응형 레이어**: `apps/dashboard/index.html`에 `viewport-fit=cover`를 추가하고, `App.tsx`와 `styles.css`에서 `/dashboard/upload/`(`role === "volunteer"`)에 `100dvh`, `env(safe-area-inset-top/bottom)`, 중앙 `440px` 프레임 구조를 적용했습니다.
- **진입 화면 개편 (`VolunteerPage.tsx`)**: 수거 지역·일시 통합 카드, **고민 편지 촬영하기** 메인 CTA 카드, `사본은 기기(앨범)에 저장되지 않아요` 안내, 보조 **파일로 등록하기** 버튼(기존 사진 첨부·텍스트 입력·샘플 모달)을 구성했습니다.
- **웹 내장 카메라 뷰파인더 (`camera/CameraViewfinder.tsx`, `useCameraStream.ts`)**: 후면 카메라 우선(`facingMode: { ideal: "environment" }`)과 안전한 `continuous` 오토포커스 적용, 노란 4코너 가이드 프레임, 자동/수동 토글, 셔터 캡처(메모리 JPEG DataURL), 썸네일 카운트 배지, `완료` 시 편지 1통 저장, 카메라 오류 시 파일 등록 Fallback을 구현했습니다.
- **실시간 프레임 분석 (`camera/frameAnalysis.ts`)**: 외부 라이브러리 없이 순수 TypeScript로 가이드 내부 ROI 라플라시안 분산(선명도), 4변 경계 명도 대비(가장자리 인식), 프레임 간 MAD(손떨림), 평균 휘도(조도)를 계산합니다.

## 검증

- `node --import tsx --test apps/dashboard/test/camera-analysis.test.ts`: 6개 통과
- `npm run docs:sync` 및 `npm run finish` 실행 결과 확인
