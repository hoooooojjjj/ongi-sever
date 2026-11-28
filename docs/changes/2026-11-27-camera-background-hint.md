# 카메라 촬영 진입 시 배경 안내 지시문 1초 표시

## 달라지는 점

- 봉사자(`/dashboard/upload/`)·우체부(`/dashboard/postman/`) 공통 `CameraViewfinder`에서 촬영 화면이 열릴 때 Figma 디자인(node `1318:836`)과 동일한 스타일(`#1A1A1A` 85%, `6px 12px`, `15px`)의 `깔끔한 배경에서 찍어 주세요` 지시문이 상단에 1초간 표시된 뒤 부드럽게 페이드아웃되어 사라집니다.

## 변경 이유·영향 영역

- 촬영 시작 직후 깔끔한 배경 확보를 안내하되, 촬영 중 시야를 가리지 않도록 1초 후 자동으로 숨깁니다.
- 영향 파일: `apps/dashboard/src/shared/camera/CameraViewfinder.tsx`, `apps/dashboard/src/app/styles.css`, `docs/features/camera-capture.md`.

## 검증

- `npm run format`, `npm run typecheck`, `npm run architecture:check`, `npm run build`, `npm run docs:check`, `npm run docs:coverage`, `npm run format:check` 및 `npm test` 통과 확인(로컬 빌드·합성 테스트 기준, 실기기 확인은 별도).

## 미완료·후속 작업

- 원격 push·PR·배포는 사용자 확인 후 진행합니다.
