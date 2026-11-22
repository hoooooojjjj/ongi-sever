# 2026-11-22 실제 편지지 사각형(Quad) 검출 및 잘림 방지 카메라 업그레이드

## 달라진 점

- **경량 WASM 문서 검출 도입 (`scanic@1.8.0`)**: 고정 가이드 4변 밝기 비교 대신 `documentDetector.ts`에서 `scanic` Rust/WASM 엔진(`mode: 'detect'`)으로 실제 편지지 4꼭짓점을 실시간 검출합니다.
- **잘림 방지 & 적정 크기 기하학 검증 (`quadValidation.ts`)**: 고정 테두리에 빡빡하게 맞추지 않아도 ① 화면 경계 여백(>= 2%, 잘림 방지), ② 적정 면적(16%~88%), ③ 볼록 사각형 및 내각(45°~135°)을 충족하면 편지로 인식합니다.
- **`object-fit: cover` 1:1 좌표 일치 & 실시간 폴리곤 오버레이 (`CameraViewfinder.tsx`)**: 화면에 실제로 보이는 영역만 크롭해 분석·캡처하고, 감지된 편지 테두리를 EMA 스무딩된 `<svg>` 노란 폴리곤으로 실시간 표시합니다. 선명도·조도·손떨림도 감지된 편지 내부 ROI에서만 측정합니다.

- **정지 이미지 4대 품질 검사 & V-03 재촬영 안내 (`frameAnalysis.ts`, `CameraCaptureFlow.tsx`)**: 셔터 직후 흔들림·어두움·그림자(3×3 격자 휘도 편차)·잘림을 검사하고, 불합격 시 V-03 화면(사유 칩 4종 강조 + `다시 찍기`)을 표시합니다.
- **편지 자동 원근 크롭 & V-02-1/V-02-2/V-02-3/V-04 전체 플로우**: 품질 통과 시 `scanic` `Scanner.extract`로 편지만 잘라낸 프리뷰를 V-02-1에 표시하고, 갈래 A(1장 저장) / 갈래 B(V-02-2 이어 찍기 ↔ V-02-3 나란히 확인) 저장 후 `✓ N번째 편지 저장` 토스트와 `다른 편지도 찍기`(V-02) / `편지 보내기`(V-04) 분기를 제공합니다.

## 검증

- `node --import tsx --test apps/dashboard/test/camera-analysis.test.ts apps/dashboard/test/camera-quad.test.ts`: 16개 통과
- `@ongi/dashboard` TypeScript 검사 및 Vite 프로덕션 빌드 통과
