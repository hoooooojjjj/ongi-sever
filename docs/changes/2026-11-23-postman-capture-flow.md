# 2026-11-23 우체부 답장 촬영·확인·전송 완료(P-06~P-08) 공통 카메라 직결

## 달라진 점

- **공통 카메라 단건 라벨 지원 (`apps/dashboard/src/shared/camera/CameraCaptureFlow.tsx`)**:
  - `itemIndex` prop을 선택값(optional)으로 확장해, 봉사자 앱(`itemIndex` 전달)의 기존 문구(`1번째 편지 · ...`)는 그대로 유지하면서 우체부 앱(`itemIndex` 생략)에서는 `답장 · 1장 촬영됨`, `답장 · 2장째`, `없어요 · 답장 저장 (1장)`처럼 단건 답장에 자연스러운 문구로 표시합니다.
- **P-04 → P-06 카메라 바로 열기 (`apps/dashboard/src/features/postman/PostmanPage.tsx`)**:
  - `내 답장함`에서 **`답장 촬영 · 전송하기`** 또는 **`다시 촬영 · 재전송하기`** 버튼을 눌렀을 때 임시 저장된 사진이 없으면 모달을 거치지 않고 공통 카메라(`CameraCaptureFlow`, P-06)가 바로 열립니다.
  - 이미 촬영해 둔 답장 사진이 남아 있으면 **P-07 답장 보내기 확인** 화면으로 바로 진입해 이어서 확인·추가 촬영(`+ 더 찍기`)할 수 있습니다.
  - 0장 상태에서 카메라를 닫으면 `내 답장함`으로 복귀하며, 카메라 권한 거부·미지원 환경에서는 `파일로 추가` Fallback 모달(`PrototypePageEditor`)로 전환됩니다.
- **P-07 답장 보내기 확인 전체 화면 (`apps/dashboard/src/features/postman/PostmanReplyReviewView.tsx`, `styles.css`)**:
  - 기존 모달(`답장 사진 등록`)을 독립 전체 화면으로 교체했습니다.
  - 편지 접수일·카테고리, `고민 다시 보기`(P-02 왕복), 수정 요청 건의 경우 수정 요청 사유 박스, 3열 썸네일 그리드(개별 삭제 `✕`·`+ 더 찍기`), `사본은 기기(앨범)에 저장되지 않아요` + `파일로 추가`, `작성 가이드라인을 확인했어요` 체크박스 + `가이드라인 보기`(P-05 왕복), 하단 고정 **`답장 보내기 ({N}장)`** CTA를 제공합니다.
- **전송 중 로딩·실패 재시도·P-08 완료 화면 (`apps/dashboard/src/features/postman/PostmanReplyCompleteView.tsx`)**:
  - 제출 시 전체 화면 로딩(`PostmanSendingView`, 뒤로가기/이탈 경고)을 표시하고, 전송 실패 시 촬영한 사진을 유지한 채 `전송하지 못했어요 · 다시 보내기` 모달을 띄웁니다.
  - 전송 성공 시 기존 완료 모달을 대체하는 전체 화면 **P-08 답장 전송 완료**(`PostmanCompleteView`)에서 편지 날짜·카테고리·답장 장수만 표시(내부 편지 해시값 비노출)하고 **`처음으로`** 버튼으로 복귀합니다.

## 검증

- `npm run typecheck && npm run architecture:check && node --import tsx --test apps/dashboard/test/*.test.ts test/tooling.test.mjs`: 타입체크·모듈 경계 검사 및 대시보드/도구 단위 테스트 114건 통과
- `npm run format && npm run docs:sync && npm run deploy:config:check && npm run build && npm run docs:check && npm run docs:coverage:strict && npm run format:check`: 빌드, 문서 동기화·커버리지, 포맷 검사 통과
- 미실시 검증: `apps/api/test/*.test.ts`는 현재 샌드박스 환경의 로컬 포트 바인딩 제한(`EPERM 127.0.0.1`)으로 실행하지 않았으며, 실물 스마트폰 HTTPS 카메라 테스트는 개발 서버 + 터널 환경에서 사용자가 직접 확인합니다.

## 미완료 사항

- 기존 브라우저 E2E 스크립트(`apps/dashboard/test/browser-*.mjs`)의 우체부 답장 UI 셀렉터 정렬은 후속 작업으로 남아 있습니다.
