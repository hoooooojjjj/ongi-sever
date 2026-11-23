# 2026-11-23 우체부 답장 촬영·확인·전송 완료(P-06~P-08) 공통 카메라 직결

## 달라진 점

- **공통 카메라 단건 라벨·이어 찍기 추가(`existingPhotos`)·단건 다시 찍기(`retakePageNumber`) 지원 (`apps/dashboard/src/shared/camera/CameraCaptureFlow.tsx`)**:
  - `itemIndex` prop을 선택값(optional)으로 확장해, 봉사자 앱(`itemIndex` 전달)의 기존 문구(`1번째 편지 · ...`)는 그대로 유지하면서 우체부 앱(`itemIndex` 생략)에서는 `답장 · 1장 촬영됨`, `답장 · 2장째`, `없어요 · 답장 저장 (1장)`처럼 단건 답장에 자연스러운 문구로 표시합니다.
  - `existingPhotos` prop을 통해 P-07의 **`＋ 더 찍기`** 클릭 시 기존 촬영본이 하단 스트립에 표시된 **P-06-2(이 답장에 장 추가)** 모드로 바로 진입하도록 지원합니다.
  - `retakePageNumber` prop을 통해 P-07의 **장 탭 → 크게 보기 → 다시 찍기** 시 해당 1장만 재촬영·교체(`이 사진으로 바꾸기` / `다시 찍기`)할 수 있도록 지원합니다.
- **P-04 → P-06 카메라 바로 열기 & 암호화 임시 저장 (`apps/dashboard/src/features/postman/PostmanPage.tsx`, `draftStorage.ts`)**:
  - `내 답장함`에서 **`답장 촬영 · 전송하기`** 또는 **`다시 촬영 · 재전송하기`** 버튼을 눌렀을 때 임시 저장된 사진이 없으면 모달을 거치지 않고 공통 카메라(`CameraCaptureFlow`, P-06)가 바로 열립니다.
  - 이미 촬영해 둔 답장 사진이 남아 있으면 **P-07 답장 확인 · 보내기** 화면으로 바로 진입합니다.
  - 미전송 답장 사진은 봉사자 V-04/V-06과 동일하게 IndexedDB + Web Crypto AES-GCM(256-bit)으로 기기에 암호화 임시 저장되며, 전송 실패 시에도 유지되고 전송 성공 시 즉시 삭제됩니다.
- **P-07 답장 확인 · 보내기 전체 화면 (`apps/dashboard/src/features/postman/PostmanReplyReviewView.tsx`, `styles.css`)**:
  - 시안과 동일하게 상단 `<` 뒤로가기, **`답장 1통({N}장 분량)을 보낼까요?`**, **`{YY.MM.DD.} 고민 편지에 연결돼요`**, V-04와 같은 3열 썸네일 그리드(`✕` 개별 삭제 · 장 탭 시 **크게 보기 · 다시 찍기** · **`＋ 더 찍기`** → P-06-2), 하단 **`답장 보내기`** 버튼으로 구성했습니다(수정 요청 건은 사유 박스 표시).
- **전송 중 로딩·실패 재시도·P-08 완료 화면 (`apps/dashboard/src/features/postman/PostmanReplyCompleteView.tsx`)**:
  - 제출 시 전체 화면 로딩(`PostmanSendingView`, 뒤로가기/이탈 경고)을 표시하고, 전송 실패 시 촬영한 사진을 유지한 채 `전송하지 못했어요 · 다시 보내기` 모달을 띄웁니다.
  - 전송 성공 시 기존 완료 모달을 대체하는 전체 화면 **P-08 답장 전송 완료**(`PostmanCompleteView`)에서 가벼운 축하 애니메이션(편지 봉투 팝인·링·파스텔 반짝임, `prefers-reduced-motion` 존중)과 함께 편지 해시 코드 대신 수거 날짜 기반 요약(`{MM.DD.} 편지 답장 · {N}장 · {MM.DD} 제출`)을 표시하고, **`처음으로 돌아가기`** 및 **`다른 고민 편지 고르기`**로 P-01(`고민 편지 고르기`)로 복귀합니다.

## 검증

- `npm run typecheck && npm run architecture:check && node --import tsx --test apps/dashboard/test/*.test.ts test/tooling.test.mjs`: 타입체크·모듈 경계 검사 및 대시보드/도구 단위 테스트 114건 통과
- `npm run format && npm run docs:sync && npm run deploy:config:check && npm run build && npm run docs:check && npm run docs:coverage:strict && npm run format:check`: 빌드, 문서 동기화·커버리지, 포맷 검사 통과
- 미실시 검증: `apps/api/test/*.test.ts`는 현재 샌드박스 환경의 로컬 포트 바인딩 제한(`EPERM 127.0.0.1`)으로 실행하지 않았으며, 실물 스마트폰 HTTPS 카메라 테스트는 개발 서버 + 터널 환경에서 사용자가 직접 확인합니다.

## 미완료 사항

- 기존 브라우저 E2E 스크립트(`apps/dashboard/test/browser-*.mjs`)의 우체부 답장 UI 셀렉터 정렬은 후속 작업으로 남아 있습니다.
