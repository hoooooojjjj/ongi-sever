<!-- feature: {"id":"postman-mobile","title":"우체부 모바일 앱 (P-01~P-08)","owner":"대시보드","status":"개발 중","paths":["apps/dashboard/src/features/postman/"]} -->

# 우체부 모바일 앱 (P-01~P-08)

## 목적

우체부가 `/dashboard/postman/` 모바일 앱웹 환경에서 답장을 기다리는 고민 편지를 고르고, 사본·텍스트를 읽은 뒤 손편지 답장을 웹 내장 카메라로 촬영·확인·전송하며, 직원 수정 요청 시 사유를 확인하고 재전송할 수 있는 전체 흐름(P-01~P-08)을 제공합니다.

## 현재 가능한 것

- 우체부는 로그인·아이디 입력 없이 진입합니다. 새 브라우저는 로컬 저장소에 난수 기반 익명 식별자를 만들고 편지 선택·내 답장함·암호화 사진 초안·수정본 재제출을 같은 식별자로 연결합니다. 다른 브라우저는 별도 식별자를 사용하며 직원 화면에는 이름이나 식별자 대신 `익명 우체부`로 표시합니다. 기존 시연 계정으로 선택한 편지는 그 브라우저의 이전 식별자를 유지해 잃지 않습니다.
- 익명 식별자는 인증 수단이 아닙니다. 브라우저 저장 자료를 지우면 기존 선택·초안에 접근할 수 없으며, 기존 3주 자동 반환 규칙이 적용됩니다. 익명 우체부는 일반 편지만 선택하고 고위험 편지의 기존 전문 우체부 제한은 유지합니다.

- **공통 모바일 앱웹 셸**: `100dvh`, `env(safe-area-inset-*)`, 스마트폰 풀폭 / PC `440px` 중앙 프레임으로 표시하며 전역 초록색 성공 토스트를 숨겨 전용 화면·모달과 중복되지 않게 합니다.
- **P-01 고민 편지 고르기 (`PostmanPage.tsx`)**:
  - 상단 세그먼트 탭(`고민 편지 고르기` / `내 답장함`, 선택=흰색)으로 전환합니다.
  - 내부 편지 해시 코드를 노출하지 않고 `YY.MM.DD.` 접수 날짜·카테고리·기다린 일수·텍스트 앞 2줄 미리보기로 카드를 표시합니다.
  - 14px 컴팩트 카테고리 칩 필터(선택=노란색)는 현재 선택 가능한 편지가 **1통 이상 있는 카테고리만** 건수(`전체 N`, `카테고리명 N`)와 함께 표시하며, 정렬(`오래 기다린 순` / `최근 접수 순`)을 제공합니다.
- **P-02 고민 편지 상세 · 사본 (`PostmanPage.tsx`)**:
  - 모달 대신 독립 전체 화면(`✕` 뒤로가기)으로 열리며, `텍스트` / `사본` 세그먼트 탭(텍스트 기본)과 사본 저장·캡처 금지 안내를 제공합니다.
  - 하단 **`내 답장함에 담기`** 버튼으로 일반 확정 편지(고위험군은 `시연 우체부 라` 전용)를 즉시 자율 선택합니다.
  - 이미 담은 편지(`claimed`, `revision`)를 열람하면 `openLetter` 명령으로 `lastOpenedAt`을 기록합니다.
- **P-02-1 담기 안내 모달 (`PostmanPage.tsx`)**:
  - 담기 직후 편지가 고민 편지 목록에서 `내 답장함`으로 이동함을 명시(다른 우체부 비노출·작성 필요 편지 최대 4통 제한·2주 리마인드/3주 자동 반환 안내)하고 **`내 답장함으로 가기`**를 제공합니다.
  - 이미 작성 필요한 편지(`claimed`, `assignment_pending`, `revision`) 4통을 보유한 상태에서 새 편지를 선택하면 **`내 답장함에 편지가 가득 찼어요`** 모달과 **`내 답장함으로 가기`** 버튼을 표시합니다.
- **P-04 내 답장함 (`PostmanPage.tsx`, `summary.ts`)**:
  - 상단 `손편지로 답장을 써 주세요` 문구 하단에 컴팩트 현황 바(`작성 필요` / `작성 완료`)를 표시해 우체부가 본인의 남은 작성 건수와 완료 건수를 한눈에 확인할 수 있습니다.
  - 카드 우선순위를 **수정 요청(연한 빨강 카드·`수정 요청` 배지·수정 사유 항목/메시지·`고민 다시 보기`) → 작성 중(흰색 카드·베이지 `작성 중` 배지·`포기`·`답장 촬영 · 전송하기`) → 답장 완료** 순으로 정렬합니다.
  - 하단 문서 아이콘 행으로 **P-05 답장 작성 가이드라인** 페이지에 진입합니다.
- **P-05 작성 가이드라인 (`PostmanGuidelineView.tsx`)**:
  - Figma(`node-id=972-851`) 디자인을 반영한 독립 전체 페이지(`<` 뒤로가기, 5개 항목·아이콘 카드·구분선)로 제공합니다.
- **P-06 / P-06-2 답장 촬영 (`CameraCaptureFlow` 연동)**:
  - `답장 촬영 · 전송하기` 또는 `다시 촬영 · 재전송하기` 클릭 시 임시 저장 사진이 0장이면 모달 없이 공통 카메라(**P-06**, `continuousBatch={false}`, `itemIndex` 생략 단건 문구)가 바로 열립니다. 이미 촬영해 둔 장이 있으면 P-07로 바로 이동합니다.
  - P-07의 **`＋ 더 찍기`** 클릭 시 기존 촬영본이 하단 스트립에 유지되는 **P-06-2(이 답장에 장 추가)** 모드로 진입합니다.
  - 카메라 권한 거부·미지원 환경에서는 `파일로 추가` Fallback 모달(`PrototypePageEditor`)로 전환할 수 있습니다.
- **P-07 답장 확인 · 보내기 (`PostmanReplyReviewView.tsx`)**:
  - 상단 `<` 뒤로가기, **`답장 1통({N}장 분량)을 보낼까요?`**, **`{YY.MM.DD.} 고민 편지에 연결돼요`** 헤더(수정 요청 건은 수정 사유 박스 포함), 하단 고정 **`답장 보내기`** 버튼으로 구성합니다.
  - 봉사자 V-04와 같은 3열 썸네일 그리드를 제공하며, 우측 상단 **`✕`**로 개별 장 삭제, **장 탭 → 크게 보기 · 다시 찍기**(해당 장만 단건 재촬영해 원래 순서에 교체)를 지원합니다.
- **전송 중 · 실패 재시도 · 기기 암호화 임시 저장 (`PostmanReplyCompleteView.tsx`, `draftStorage.ts`)**:
  - 미전송 답장 사진은 봉사자 V-04/V-06과 동일하게 **IndexedDB + Web Crypto AES-GCM(256-bit, non-extractable key)**으로 기기 내에 암호화 임시 보관되며(Mock/API 모드 모두 동작), 전송 성공 시 즉시 삭제됩니다.
  - 전송 중 전체 화면 로딩(`PostmanSendingView`, 뒤로가기·이탈 경고)을 표시하고, 실패 시 촬영본을 유지한 채 **`전송하지 못했어요 · 다시 보내기`** 모달을 띄웁니다.
- **P-08 보내기 완료 (`PostmanReplyCompleteView.tsx`)**:
  - 가벼운 축하 애니메이션(편지 봉투 팝인·노란 링·파스텔 반짝임, `prefers-reduced-motion` 존중)과 함께 편지 코드 대신 수거 날짜 기반 요약(`{MM.DD.} 편지 답장 · {N}장 · {MM.DD} 제출`)을 표시하고, **`처음으로 돌아가기`** / **`다른 고민 편지 고르기`**로 **P-01**로 복귀합니다.
- **2주 미작성 리마인드 및 3주 자동 반환 (`reminders.ts`, `PostmanNoticeModal.tsx`)**:
  - `내 답장함에 담기`를 누른 시점(`selectedAt`) 기준으로 **14일(2주)** 이상 미작성 시 `/postman` 진입 즉시 리마인드 팝업(`아직 답장을 기다리는 편지가 있어요` + 남은 일수 + `답장하러 가기` / `나중에 답장할게요`)을 띄웁니다.
  - **21일(3주)** 이상 미작성 시 Mock(`transitions.ts`)과 MVP 서버(`domain.ts`, `service.ts`) 모두 자동으로 `available` 상태로 편지함에 반환하고, 해당 우체부가 `/postman`에 진입하면 3주 반환 안내 팝업(`편지가 다시 편지함으로 돌아갔어요` + `편지함 둘러보기`)을 1회 노출합니다.

## 아직 안 되는 것

- 실제 우체부 계정 인증·세션 관리·푸시 알림(수정 요청 도착 알림 등)
- 다른 브라우저·기기로 익명 식별자와 암호화 사진 초안을 옮겨서 이어 쓰기
- 기존 브라우저 E2E 스크립트(`apps/dashboard/test/browser-smoke.mjs`, `browser-role-flow.mjs`, `browser-mvp-flow.mjs`, `browser-processing.mjs`, `browser-quick-review.mjs`, `browser-revision-feedback.mjs`)의 새 P-01~P-08 UI 셀렉터 정렬
- MVP 서버의 명령 호출과 무관한 백그라운드 주기적(크론) 14일 자동 포기 스케줄러
- 실물 스마트폰(iOS Safari / Android Chrome) 다양한 조명 환경에서의 촬영 임계값 현장 미세 조정

## 관련 코드·API

- `apps/dashboard/src/features/postman/PostmanPage.tsx`: P-01/P-02/P-02-1/P-04 상태·흐름 제어 및 카메라/전송 연결
- `apps/dashboard/src/features/postman/PostmanGuidelineView.tsx`: P-05 작성 가이드라인 독립 전체 페이지
- `apps/dashboard/src/features/postman/PostmanReplyReviewView.tsx`: P-07 답장 확인·보내기 전체 화면(3열 그리드·크게 보기·다시 찍기)
- `apps/dashboard/src/features/postman/PostmanReplyCompleteView.tsx`: 전송 중 로딩(`PostmanSendingView`) 및 P-08 완료 화면(`PostmanCompleteView`)
- `apps/dashboard/src/features/postman/draftStorage.ts`: 미전송 답장 암호화 IndexedDB 임시 저장소(`ongi-postman-draft-v1`)
- 공통 카메라 연동: [모바일 웹 내장 카메라 촬영](camera-capture.md) (`apps/dashboard/src/shared/camera/`)
- 데이터·API 경계: [역할별 웹 진입·공통 접수 데이터 연결](role-data-flow.md), [공유 MVP 업무 서버](mvp-backend.md) (`openLetter`, `requestLetter`, `releaseLetter`, `submitReply`)

## 검증 방법

- `node --import tsx --test apps/dashboard/test/prototype.test.ts`: `lastOpenedAt` 기록 및 14일 미열람 자동 포기 포함 단위 테스트 통과
- `node --import tsx --test apps/dashboard/test/*.test.ts test/tooling.test.mjs`: 대시보드·도구 단위 테스트 114건 통과
- `npm run typecheck && npm run architecture:check && npm run build && npm run docs:check && npm run docs:coverage:strict && npm run format:check`: 전체 정적 검사·빌드·문서 커버리지 통과
- **미실시 검증**: `apps/api/test/*.test.ts`(샌드박스 로컬 포트 바인딩 제한) 및 실물 스마트폰 HTTPS 카메라 테스트는 별도 환경에서 직접 확인이 필요합니다.

## 다음 작업

- 기존 브라우저 E2E 스크립트들의 우체부 UI 셀렉터를 P-01~P-08 기준으로 정렬
- 실물 모바일 기기(HTTPS 터널 또는 배포 환경)에서 P-01 → P-02 → P-04 → P-06/P-06-2 → P-07 → P-08 및 수정 요청 재전송 시나리오 E2E 점검
- 운영 인증 확정 후 시연 우체부 계정 전환을 실제 인증 세션으로 교체

## 2026-12-01 촬영 영역·품질 확인 보강

답장 촬영과 파일 등록에 공통 ML 문서 검출·품질 경고 후 예외 사용을 연결했습니다. 후속 사용자 요청으로 촬영 중 수동 모서리 수정·마지막 사진 확대·별도 확대 화면은 제거했습니다. 흰 배경·저대비 경계가 불확실하면 원본 전체를 유지하고 확인을 요구합니다. 자동초점·모델 준비가 수동 셔터를 막지 않으며, 정지 사진 검출 대기는 최대 1.2초 후 원본 확인으로 이어집니다. 저장된 장의 P-07 크게 보기·재촬영은 유지합니다. 기존 장 추가는 새 장만 붙이고 특정 장 재촬영은 한 장만 제자리 교체합니다. 기본 10장 상한에 도달하면 더 찍기를 차단합니다. 초안은 Mock/API 모두 기존 암호화 IndexedDB로 복원하고 평문 초안을 새로 기록하지 않습니다. 실제 모바일 인식률은 미검증이며 합성 브라우저 검증과 구분합니다. 자세한 검증과 한계는 [카메라 기능](camera-capture.md)을 따릅니다.

특정 장 재촬영 중 카메라 권한 오류로 파일 등록을 선택해도 해당 장만 교체합니다. 파일 편집기의 대상은 한 장으로 제한하고 다른 장의 순서는 유지합니다. 서버 파일 용량 제한은 최종 JPEG 생성 시에도 확인합니다.
