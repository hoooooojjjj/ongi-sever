<!-- feature: {"id":"camera-capture","title":"모바일 웹 내장 카메라 촬영","owner":"대시보드","status":"개발 중","paths":["apps/dashboard/src/shared/camera/","apps/dashboard/src/features/volunteer/","apps/dashboard/test/camera-analysis.test.ts","apps/dashboard/test/camera-quad.test.ts","apps/dashboard/test/volunteer-flow.test.ts"]} -->

# 모바일 웹 내장 카메라 촬영

## 목적

봉사자(`/dashboard/upload/`)와 우체부(`/dashboard/postman/`)가 모바일 앱웹 환경에서 기기 앨범에 사본을 남기지 않고 고민 편지·답장을 연속 촬영하고, 실시간 가장자리 인식·선명도 피드백과 "다음 장이 있나요?" 확인 흐름을 통해 안전하게 접수할 수 있도록 합니다.

## 현재 가능한 것

- **도메인 독립 공통 모듈 (`apps/dashboard/src/shared/camera/`)**:
  - `CameraCaptureFlow`, `useCameraCaptureFlow`: 버튼 클릭 → V-02 뷰파인더 → 셔터 직후 정지 이미지 품질 검사(흔들림·어두움·그림자·잘림) → 불합격 시 V-03 재촬영 안내, 통과 시 `scanic` 편지 크롭 후 V-02-1("이 편지에 다음 장이 있나요?") → 갈래 B(V-02-2 이어 찍기 ↔ V-02-3 여러 장 묶어 저장) → 저장 완료 토스트(`N번째 편지 저장`) + `다른 편지도 찍기`(V-02) / `편지 보내기`(V-04) 분기를 공통 플로우로 제공합니다.
  - `CameraViewfinder`, `useCameraStream`: `getUserMedia` 후면 카메라(`facingMode: { ideal: "environment" }`)와 `continuous` 오토포커스 안전 적용, 노란 4코너 가이드 프레임, `자동`/`수동` 토글, 셔터 플래시, 좌측 하단 썸네일 카운트 배지, 종료 시 하드웨어 트랙 즉시 해제를 처리합니다.
  - `documentDetector.ts`, `quadValidation.ts`: `scanic`(Rust/WASM)으로 실제 편지지 4꼭짓점 사각형(Quad)을 검출하고, 화면 경계 잘림 여부(여백 2% 이상)·적정 면적(16%~88%)·볼록성·내각(45°~135°)을 검증하며, `object-fit: cover` 실제 표시 영역과 1:1로 좌표를 일치시켜 실시간 `<svg>` 노란 폴리곤 오버레이를 그립니다.
  - `frameAnalysis.ts`: 감지된 편지 사각형 내부 ROI의 4-이웃 라플라시안 분산(선명도), 프레임 간 MAD(손떨림), 평균 휘도(조도)를 실시간 평가합니다.
- **개인정보 보호 및 Fallback**:
  - 촬영 이미지는 브라우저 메모리 JPEG DataURL로만 다루어 기기 앨범에 저장하지 않습니다.
  - 카메라 권한 거부·미지원·HTTP 환경에서는 안내와 함께 **파일로 등록하기** Fallback(`PrototypePageEditor`)으로 전환할 수 있습니다.
- **봉사자 앱 전체 흐름 (`/dashboard/upload/`)**:
  - **V-01 홈**: 수거 지역·일시 + `고민 편지 촬영하기` + `사본은 기기(앨범)에 저장되지 않아요`까지 단순화(미전송 목록 복구 배너 제공).
  - **V-02-2 취소 확인 팝업 & V-03 도움말**: 1장 이상 촬영 중 `✕` 클릭 시 `지금까지 찍은 N장 저장 / 계속 이어 찍기 / 저장하지 않고 나가기` 확인 팝업 표시, 같은 편지 3회 연속 실패 시 `촬영 도움말 보기` 링크 노출, `qualityConfig` prop으로 서버 조정 가능한 품질 기준값 주입 지원.
  - **V-04 촬영 목록(묶음)**: 3열 썸네일 그리드, 노란 번호 배지, `×` 통째 삭제, 복수 장 편지에만 `N장 분량` 배지, `+ 더 찍기`, Web Crypto AES-GCM + IndexedDB 암호화 임시 저장(전송 성공 시 즉시 삭제).
  - **V-06 전송 중 & V-07 완료**: 전송 중 뒤로가기·앱 종료 경고, 실패 시 `전송하지 못했어요 · 다시 보내기` 팝업(V-04 목록 유지), 완료 화면에서 편지 고유 코드 비노출(묶음명 `YY.MM.DD.(요일).HH:mm.지역`과 통 수만 표시), `처음으로` 클릭 시 지역 유지·수거 일시 현재 초기화.
- **적용 화면**:
  - 봉사자(`/dashboard/upload/`): 모바일 반응형 최상위 레이어(`100dvh`, `env(safe-area-inset-*)`, 최대 440px)와 **고민 편지 촬영하기** 버튼 연결 (`continuousBatch={true}`, `itemIndex` 표시)
  - 우체부(`/dashboard/postman/`): `내 답장함` 카드의 **답장 촬영 · 전송하기** / **다시 촬영 · 재전송하기** 버튼에서 임시 저장 사진이 0장일 때 공통 카메라(`P-06`, `continuousBatch={false}`, `itemIndex` 생략으로 단건 답장 문구 표시)를 바로 열고, 저장 직후 **P-07 답장 보내기 확인** → **전송 중** → **P-08 답장 전송 완료** 전체 화면 흐름으로 연결

## 아직 안 되는 것

- 촬영본 원근 보정(자동 크롭·평탄화) 후처리
- 실제 스마트폰(iOS Safari / Android Chrome) 다양한 조명·배경 환경에 맞춘 선명도·가장자리 임계값 현장 미세 조정

## 관련 코드·API

- `apps/dashboard/src/shared/camera/types.ts`: `CapturedPhoto`, `CameraErrorKind`
- `apps/dashboard/src/shared/camera/documentDetector.ts`: `scanic` WASM 문서 사각형 검출 어댑터 (`detectDocumentQuad`)
- `apps/dashboard/src/shared/camera/quadValidation.ts`: `evaluateQuadPlacement`, `computeCoverCropRect`, `smoothQuad`
- `apps/dashboard/src/shared/camera/frameAnalysis.ts`: `evaluateFrameQuality`, `analyzeSharpness`, `analyzeDocumentEdges`, `computeFrameMotion`, `rgbaToGrayscale`
- `apps/dashboard/src/shared/camera/useCameraStream.ts`: `useCameraStream`
- `apps/dashboard/src/shared/camera/CameraViewfinder.tsx`: `CameraViewfinder`
- `apps/dashboard/src/shared/camera/useCameraCaptureFlow.ts`: `useCameraCaptureFlow`
- `apps/dashboard/src/shared/camera/CameraCaptureFlow.tsx`: `CameraCaptureFlow`
- `apps/dashboard/src/features/volunteer/VolunteerPage.tsx`: 봉사자 촬영 진입 연결
- `apps/dashboard/src/features/postman/PostmanPage.tsx`: 우체부 답장 촬영 직접 진입 및 P-06~P-08 흐름 연결
- `apps/dashboard/src/features/postman/PostmanReplyReviewView.tsx`: 우체부 P-07 답장 확인·보내기 전체 화면(V-04 3열 그리드·장 탭 크게 보기/다시 찍기·P-06-2 장 추가)
- `apps/dashboard/src/features/postman/PostmanReplyCompleteView.tsx`: 우체부 답장 전송 중·P-08 전송 완료 전체 화면
- `apps/dashboard/src/features/postman/draftStorage.ts`: 우체부 미전송 답장 암호화 IndexedDB 임시 저장(봉사자 V-04/V-06 동일 방식)

## 검증 방법

- `node --import tsx --test apps/dashboard/test/camera-analysis.test.ts apps/dashboard/test/camera-quad.test.ts`: 선명도·조도·움직임 및 사각형 잘림·면적·내각·비율 크롭 15개 테스트 통과
- `npm run finish`: 타입체크, 전체 테스트, 빌드, 문서 동기화·커버리지, 포맷 검사 통과

## 다음 작업

- HTTPS 환경의 실물 모바일 기기(iOS Safari / Android Chrome)에서 후면 카메라 초점·조명별 임계값 테스트 및 보정
- 필요 시 촬영 완료 정지 이미지에 대한 경량 원근 보정 추가 검토
