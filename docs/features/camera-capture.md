<!-- feature: {"id":"camera-capture","title":"모바일 웹 내장 카메라 촬영","owner":"대시보드","status":"개발 중","paths":["apps/dashboard/src/shared/camera/","apps/dashboard/src/features/volunteer/","apps/dashboard/test/camera-analysis.test.ts","apps/dashboard/test/camera-quad.test.ts","apps/dashboard/test/volunteer-flow.test.ts"]} -->

# 모바일 웹 내장 카메라 촬영

## 목적

봉사자(`/dashboard/upload/`)와 우체부(`/dashboard/postman/`)가 모바일 앱웹 환경에서 기기 앨범에 사본을 남기지 않고 고민 편지·답장을 연속 촬영하고, 실시간 가장자리 인식·선명도 피드백·원근 크롭·"다음 장이 있나요?" 확인 흐름을 통해 안전하게 접수할 수 있도록 합니다.

## 현재 가능한 것

- **도메인 독립 공통 모듈 (`apps/dashboard/src/shared/camera/`)**:
  - `CameraCaptureFlow`, `useCameraCaptureFlow`: 버튼 클릭 → V-02/P-06 뷰파인더 → 셔터 직후 정지 이미지 품질 검사(흔들림·어두움·그림자·잘림) → 불합격 시 V-03 재촬영 안내(3회 연속 실패 시 `촬영 도움말 보기`), 통과 시 `scanic` 원근 크롭(`detectAndExtractDocument`) 후 V-02-1("다음 장이 있나요?") → 갈래 B(V-02-2 이어 찍기 ↔ V-02-3 여러 장 묶어 저장) → 저장 분기를 공통 플로우로 제공합니다.
  - **역할별 모드 지원**:
    - 봉사자 연속 묶음(`continuousBatch={true}`, `itemIndex` 전달): 저장 후 토스트(`N번째 편지 저장`) + `다른 편지도 찍기`(V-02) / `편지 보내기`(V-04) 분기 제공.
    - 우체부 단건 답장(`continuousBatch={false}`, `itemIndex` 생략): `답장 · 1장 촬영됨` 등 단건 문구 표시, `existingPhotos`로 **P-06-2(이 답장에 장 추가)** 이어 찍기 지원, `retakePageNumber`로 **특정 1장 다시 찍기** 교체 확인 지원.
  - `CameraViewfinder`, `useCameraStream`: `getUserMedia` 후면 카메라(`facingMode: { ideal: "environment" }`)와 `continuous` 오토포커스 안전 적용, 상단 배경 안내 지시문(`깔끔한 배경에서 찍어 주세요`) 상시 표시, 전체 화면 인식 기반 **동적 노란 4모서리 L-브래킷 오버레이**(미감지 시 화면 외곽 반투명 대기 → 감지 시 60fps `requestAnimationFrame` 보간으로 편지 네 모서리·기울기에 밀착, 유실 프레임 3틱 히스테리시스 + 적응형 스무딩·데드밴드), `자동`/`수동` 토글(`AUTO_SHUTTER_STREAK = 3`, 실패 시 1씩 완화 감소), 셔터 플래시, 좌측 하단 썸네일 카운트 배지, 종료 시 하드웨어 트랙 즉시 해제를 처리합니다.
  - `documentDetector.ts`, `quadValidation.ts`: `scanic@1.8.0`(Rust/WASM, `minDetectionConfidence` 라이브 `0.42` / 정지 `0.45`)으로 실제 편지지 4꼭짓점 사각형(Quad)을 검출하고 `Scanner.extract`로 원근 보정 크롭을 수행합니다. 전체 화면 촬영이 가능하도록 경계 여백(`0.8%` 이상)·적정 면적(`12%~96%`)·볼록성·내각(`45°~135°`)을 검증하며, `object-fit: cover` 실제 표시 영역과 1:1로 좌표를 일치시킵니다.
  - `frameAnalysis.ts`: 감지된 편지 사각형 내부 ROI(단일 8% 축소, 이중 축소 제거)를 **6×6 타일로 분할해 상위 25% 블록의 4-이웃 라플라시안 분산**(여백 희석 방지)으로 선명도를 측정합니다(라이브 `320px` 기준 `18` / 정지 `480px` 기준 `14`). 프레임 간 MAD(손떨림: 라이브 `18` / 정지 `24`), 평균 휘도(조도), 3×3 격자 휘도 편차(그림자: `95`)를 평가하며 `CameraQualityConfig`(`live`, `capture`, `quad`)로 외부 임계값 오버라이드를 지원합니다.
- **개인정보 보호 및 Fallback**:
  - 촬영 이미지는 브라우저 메모리 JPEG DataURL로만 다루어 기기 앨범에 저장하지 않습니다.
  - 카메라 권한 거부·미지원·HTTP 환경에서는 안내와 함께 **파일로 등록하기** Fallback(`PrototypePageEditor`)으로 전환할 수 있습니다.
  - 로컬 모바일 HTTPS 테스트용으로 `apps/dashboard/vite.config.ts`에 `server.allowedHosts: [".trycloudflare.com"]`를 허용했습니다.
- **봉사자 앱 전체 흐름 (`/dashboard/upload/`, V-01~V-07)**:
  - **V-01-1/2 수거 지역 선택 (`VolunteerPage.tsx`)**: 촬영 전 수거 지역을 먼저 선택하는 전용 화면입니다(지역 미선택 시 하단 `다음` 버튼 회색 비활성 `#F2F2F1`, 커스텀 드롭다운 선택 시 노란색 `#FDD509` 활성화 및 마지막 지역 `localStorage` 기억). 수거 일시 수동 입력을 제거하고 업로드 시점에 접수 시각을 자동 기록합니다.
  - **V-01-3 촬영 시작 & 임시 저장 목록 (`VolunteerReadyView.tsx`, `VolunteerLetterGrid.tsx`, `draftStorage.ts`)**: V-01에서 `다음` 클릭 또는 V-04에서 뒤로가기(`<`) 시 진입합니다. 한 화면에서 0명(`촬영한 고민 편지 0명`, `고민 편지 촬영하기` 카드 + `아직 촬영한 편지가 없어요`, 비활성 `업로드하기`)과 N명(`촬영한 고민 편지 N명`, 동일 패딩의 촬영 카드에서 빈 문구만 제거 + 바로 아래 `+ 더 찍기` 없는 3열 그리드, 활성 `업로드하기`) 두 상태를 분기합니다. `고민 편지 촬영하기`는 V-04 `+ 더 찍기`와 동일하게 기존 임시 편지 뒤에 누적 추가되며, Web Crypto AES-GCM(256-bit) + IndexedDB(`ongi-volunteer-draft-v1`)로 앱 내부에 암호화 임시 보관됩니다.
  - **V-02-2 취소 확인 팝업 & V-03 도움말**: 1장 이상 촬영 중 `✕` 클릭 시 `지금까지 찍은 N장 저장 / 계속 이어 찍기 / 저장하지 않고 나가기` 확인 팝업 표시, 같은 편지 3회 연속 실패 시 `촬영 도움말 보기` 링크 노출.
  - **V-04 촬영 목록 (`VolunteerReviewList.tsx`, `VolunteerLetterGrid.tsx`)**: 촬영 흐름에서 `편지 보내기` 클릭 시 진입하며 `{N}명의 고민 편지` + 피그마 `930:194` 3열 썸네일 그리드(복수 장 스택 겹침, 좌상단 노란 번호 배지, 우상단 `×` 삭제, 좌하단 `{N}장` 배지, `+ 더 찍기` 타일) + `{N}명의 고민 편지 업로드하기`를 제공합니다. 뒤로가기(`<`) 시 V-01-3으로 돌아가며 임시 저장 목록이 유지됩니다.
  - **V-06 전송 중 & V-07 완료 (`VolunteerSendingView.tsx`, `VolunteerCompleteView.tsx`, `format.ts`)**: 전송 중 뒤로가기·앱 종료 경고, 실패 시 `전송하지 못했어요 · 다시 보내기` 팝업(V-04 목록 유지), 완료 화면에서 편지 고유 코드 비노출(묶음명 `YY.MM.DD.(요일).HH:mm.지역`과 통 수만 표시), `처음으로` 클릭 시 지역 유지·수거 일시 현재 초기화.
- **우체부 앱 적용 (`/dashboard/postman/`, P-06~P-08)**:
  - 상세 흐름은 [우체부 모바일 앱 (P-01~P-08)](postman-mobile.md)을 참고하세요.

## 아직 안 되는 것

- 실제 스마트폰(iOS Safari / Android Chrome) 다양한 조명·배경 환경에 맞춘 선명도·그림자·가장자리 임계값 현장 미세 조정
- 네이티브 앱 패키징·PWA 오프라인 설치 및 카메라 하드웨어 토치(플래시) 제어

## 관련 코드·API

- `apps/dashboard/src/shared/camera/types.ts`: `CapturedPhoto`, `CameraErrorKind`, `CameraQualityConfig`
- `apps/dashboard/src/shared/camera/documentDetector.ts`: `scanic` WASM 문서 사각형 검출 및 원근 보정 크롭 (`detectDocumentQuad`, `detectAndExtractDocument`)
- `apps/dashboard/src/shared/camera/quadValidation.ts`: `evaluateQuadPlacement`, `computeCoverCropRect`, `smoothQuad`
- `apps/dashboard/src/shared/camera/frameAnalysis.ts`: `evaluateFrameQuality`, `assessCapturedPhoto`, `analyzeSharpness`, `analyzeDocumentEdges`, `computeFrameMotion`, `rgbaToGrayscale`
- `apps/dashboard/src/shared/camera/useCameraStream.ts`: `useCameraStream`
- `apps/dashboard/src/shared/camera/CameraViewfinder.tsx`: `CameraViewfinder`
- `apps/dashboard/src/shared/camera/useCameraCaptureFlow.ts`: `useCameraCaptureFlow`
- `apps/dashboard/src/shared/camera/CameraCaptureFlow.tsx`: `CameraCaptureFlow`
- `apps/dashboard/src/features/volunteer/VolunteerPage.tsx`: 봉사자 V-01 홈 및 전체 화면 상태 제어
- `apps/dashboard/src/features/volunteer/VolunteerReviewList.tsx`: 봉사자 V-04 촬영 목록(3열 그리드)
- `apps/dashboard/src/features/volunteer/VolunteerSendingView.tsx`: 봉사자 V-06 전송 중(뒤로가기/이탈 경고)
- `apps/dashboard/src/features/volunteer/VolunteerCompleteView.tsx`: 봉사자 V-07 전송 완료(코드 비노출)
- `apps/dashboard/src/features/volunteer/draftStorage.ts`: 봉사자 미전송 묶음 암호화 IndexedDB 임시 저장소(`ongi-volunteer-draft-v1`)
- `apps/dashboard/src/features/volunteer/format.ts`: `formatCollectedShort`, `formatBatchLabel`, `currentKstDateTimeLocal`
- 우체부 연동: [우체부 모바일 앱 (P-01~P-08)](postman-mobile.md)

## 검증 방법

- `node --import tsx --test apps/dashboard/test/camera-analysis.test.ts apps/dashboard/test/camera-quad.test.ts apps/dashboard/test/volunteer-flow.test.ts`: 선명도·조도·움직임·그림자·임계치 오버라이드(7건), 사각형 잘림·면적·내각·비율 크롭·스무딩(9건), 봉사자 포맷·서버 주입 임계치(4건) 총 **20개 테스트** 통과
- `npm run typecheck && npm run architecture:check && npm run build && npm run docs:check && npm run docs:coverage:strict && npm run format:check`: 전체 정적 검사·모듈 경계·빌드·문서 커버리지 통과
- **미실시 검증**: 실물 모바일 기기(iOS Safari / Android Chrome) 다양한 조명·배경 조건별 자동 셔터 감도 검증은 HTTPS 터널(`cloudflared`) 또는 배포 환경에서 수동 확인이 필요합니다.

## 다음 작업

- HTTPS 환경의 실물 모바일 기기(iOS Safari / Android Chrome)에서 후면 카메라 초점·조명별 임계값 테스트 및 필요 시 `CameraQualityConfig`로 서버 설정 연동
- 저조도 환경을 위한 토치(플래시) 토글 지원 검토
