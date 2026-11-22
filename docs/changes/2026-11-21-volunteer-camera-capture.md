# 2026-11-21 ~ 11-22 모바일 앱웹 반응형 및 공통 웹 내장 카메라 촬영 구현

## 달라진 점

- **최상위 모바일 앱웹 반응형 레이어**: `apps/dashboard/index.html`에 `viewport-fit=cover`를 추가하고, `App.tsx`와 `styles.css`에서 `/dashboard/upload/`(`role === "volunteer"`)에 `100dvh`, `env(safe-area-inset-top/bottom)`, 중앙 `440px` 프레임 구조를 적용했습니다.
- **도메인 독립 공통 카메라 모듈 (`apps/dashboard/src/shared/camera/`)**:
  - `types.ts`, `frameAnalysis.ts`: 외부 라이브러리 없이 순수 TypeScript로 가이드 내부 ROI 라플라시안 분산(선명도), 4변 경계 명도 대비(가장자리 인식), 프레임 간 MAD(손떨림), 평균 휘도(조도)를 계산합니다.
  - `useCameraStream.ts`, `CameraViewfinder.tsx`: 후면 카메라 우선(`facingMode: { ideal: "environment" }`)과 안전한 `continuous` 오토포커스 적용, 노란 4코너 가이드 프레임, 자동/수동 토글, 셔터 캡처(메모리 JPEG DataURL로 기기 앨범 미저장), 썸네일 카운트 배지, 카메라 오류 시 파일 등록 Fallback을 제공합니다.
  - `useCameraCaptureFlow.ts`, `CameraCaptureFlow.tsx`: 버튼 클릭 → 카메라 UI → 촬영 후 **다음 장이 있나요?** 확인 시트(이어 찍기 / 다시 찍기 / 묶어서 저장) → `onSave(photos)` 콜백 저장까지를 공통 플로우로 분리했습니다.
- **봉사자 · 우체부 화면 연결**:
  - `VolunteerPage.tsx`(`/dashboard/upload/`): 수거 지역·일시 통합 카드, **고민 편지 촬영하기** 메인 CTA(`CameraCaptureFlow`), `사본은 기기(앨범)에 저장되지 않아요` 안내, 보조 **파일로 등록하기** 모달(`PrototypePageEditor`)을 구성했습니다.
  - `PostmanPage.tsx`(`/dashboard/postman/`): 답장 등록 모달에 **답장 촬영하기** 버튼을 추가해 동일한 `CameraCaptureFlow`를 연결했습니다.

## 검증

- `node --import tsx --test apps/dashboard/test/camera-analysis.test.ts`: 6개 통과
- `npm run docs:sync` 및 `npm run finish` 전체 통과
