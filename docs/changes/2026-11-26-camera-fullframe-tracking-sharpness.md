# 모바일 웹 카메라 전체 화면 동적 모서리 트래킹 및 선명도 판정 완화

## 달라지는 점

- **고정 노란 박스 제거 및 전체 화면 인식 확장 (`quadValidation.ts`, `documentDetector.ts`)**:
  - 중앙 고정 `.camera-guide-frame`을 제거하고 촬영 화면 전체를 인식 영역으로 넓혔습니다.
  - 가까이서 화면 가득 편지를 찍을 수 있도록 면적 허용 범위를 `14%~90% → 12%~96%`, 경계 여백을 `1.5% → 0.8%`, `scanic` 최소 신뢰도를 `0.48/0.50 → 0.42/0.45`로 조정했습니다.
- **동적 4모서리 노란 L-브래킷 트래킹 (`CameraViewfinder.tsx`, `styles.css`)**:
  - 편지 미감지 상태에서는 4개의 노란 꺾쇠(`┌ ┐ └ ┘`)가 화면 외곽 전체(`IDLE_FRAME_QUAD`)에 반투명하게 대기하고, 편지가 감지되면 각 변의 실제 방향을 따라 4모서리에 밀착하도록 `buildCornerBracketPaths` + `requestAnimationFrame` 60fps 보간으로 부드럽게 이동합니다.
  - 적응형 스무딩·공간 데드밴드(`smoothQuadAdaptive`)와 3틱 유실 프레임 유예(`LOST_QUAD_GRACE_TICKS = 3`)를 적용해 미세 떨림과 깜빡임을 줄였습니다.
- **손편지 맞춤형 타일 선명도 계산 및 기준 완화 (`frameAnalysis.ts`, `CameraCaptureFlow.tsx`)**:
  - 전역 라플라시안 분산이 편지 빈 여백에 희석되던 문제를 해결하기 위해, ROI를 6×6 타일로 나눠 **상위 25% 블록 평균 분산**으로 선명도를 계산합니다.
  - 중복 적용되던 이중 안쪽 축소(double-inset)를 제거하고, 분석 해상도를 라이브 `320px`·정지 `480px`로 높였으며 기본 기준을 라이브 `30 → 18`, 정지 `22 → 14`(손떨림 `15/20 → 18/24`)로 완화했습니다.
  - `CameraQualityConfig.quad` 옵션이 라이브·정지·원근 크롭 경로 모두에 전달되도록 연결했습니다.

## 변경 이유·영향 영역

- 봉사자(`/dashboard/upload/`)와 우체부(`/dashboard/postman/`)가 공통으로 사용하는 촬영 화면에서 편지를 지나치게 멀리서 찍어야 했던 불편과 여백이 많은 손편지의 선명도 과도 거절을 개선합니다.
- 영향 파일: `apps/dashboard/src/shared/camera/`(`quadValidation.ts`, `documentDetector.ts`, `frameAnalysis.ts`, `CameraViewfinder.tsx`, `CameraCaptureFlow.tsx`), `apps/dashboard/src/app/styles.css`, `apps/dashboard/test/camera-quad.test.ts`, `apps/dashboard/test/camera-analysis.test.ts`, `docs/features/camera-capture.md`.

## 검증

- `node --import tsx --test apps/dashboard/test/camera-analysis.test.ts apps/dashboard/test/camera-quad.test.ts apps/dashboard/test/volunteer-flow.test.ts` 및 전체 `npm test`, `typecheck`, `architecture:check`, `build`, `docs:check`, `docs:coverage`, `format:check` 통과 확인(합성 데이터·로컬 빌드 기준).
- 실제 스마트폰 HTTPS 환경(iOS Safari / Android Chrome) 실물 편지 촬영 확인은 배포/터널 연결 후 수동 검증이 필요합니다.

## 미완료·후속 작업

- 실기기(iOS Safari / Android Chrome) 다양한 조명·배경에서 현장 미세 튜닝이 필요하면 `CameraQualityConfig`로 조정할 수 있습니다.
- 원격 push·PR·배포는 사용자 확인 후 진행합니다.
