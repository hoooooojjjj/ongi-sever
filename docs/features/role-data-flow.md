<!-- feature: {"id":"role-data-flow","title":"역할별 웹 진입·공통 접수 데이터 연결","owner":"대시보드","status":"개발 중","paths":["apps/dashboard/src/features/prototype/data-service.ts","apps/dashboard/src/features/prototype/useIntake.ts","apps/dashboard/test/role-data-flow.test.ts","apps/dashboard/test/browser-role-flow.mjs","apps/dashboard/src/features/prototype/service.ts","apps/dashboard/src/features/prototype/mock-service.ts","apps/dashboard/test/data-service.test.ts","apps/dashboard/test/browser-service-flow.mjs","apps/dashboard/src/features/volunteer/VolunteerPage.tsx","apps/dashboard/src/features/postman/PostmanPage.tsx","apps/dashboard/src/features/postman/PostmanGuidelineView.tsx","apps/dashboard/src/features/postman/PostmanReplyReviewView.tsx","apps/dashboard/src/features/postman/PostmanReplyCompleteView.tsx","apps/dashboard/src/features/postman/draftStorage.ts","apps/dashboard/src/shared/camera/CameraCaptureFlow.tsx","apps/dashboard/src/shared/camera/CameraViewfinder.tsx","apps/dashboard/src/shared/camera/frameAnalysis.ts","apps/dashboard/src/shared/camera/useCameraCaptureFlow.ts","apps/dashboard/src/shared/camera/useCameraStream.ts","apps/dashboard/test/camera-analysis.test.ts"]} -->

# 역할별 웹 진입·공통 접수 데이터 연결

이 문서의 브라우저 저장·합성 처리 설명은 기본 Mock 모드의 범위입니다. 실제 공유 API/문서 버전/사진 보관은 [MVP 업무 서버](mvp-backend.md), 분리 배포는 [배포 안내](../DEPLOYMENT.md)를 참고하세요.

## 목적

봉사자 모바일형 업로드 → 직원 PC 분류 → 우체부 모바일형 답장 → 직원 PC 검수를 서로 다른 웹 진입점과 같은 합성 데이터로 연결합니다. 기존 역할별 화면과 Mock 비동기 분석을 재사용합니다.

## 현재 가능한 것

우체부 앱에서 답장을 제출한 건의 배지는 검수 중·발송 대기 모두 ‘답장 완료’로 통일한다. 작성 중·수정 요청·반려는 구분하며 직원 검수 화면과 실제 처리 상태는 유지한다.

우체부의 ‘편지 확인·선택’ 모달에서는 해당 계정이 선택 가능한 편지의 원문 텍스트·원본 사진을 선택 전에 확인할 수 있다. 기존 문서 뷰어를 재사용하며 답장 등록은 선택 후에만 제공한다. 다른 계정 전용 편지·선택 제외·다른 우체부가 선택한 편지에는 미리보기를 제공하지 않는다.

회의에서 전문 상담가 답장·외부 기관 연계를 확정하면 고위험 분류를 유지하며 선택 가능한 상태로 넘긴다. 과거 대응 완료로 저장된 건도 최근 종료 회의에서 해당 결정을 확인한 경우 고위험 답장 가능 계정에 표시한다. 진행 중 회의·기존 선택자는 이 호환 처리에서 제외한다.

| 영역   | 유지되는 진입 경로    | 개발 서버의 짧은 별칭           |
| ------ | --------------------- | ------------------------------- |
| 봉사자 | `/dashboard/upload/`  | `/upload` → 봉사자 경로로 이동  |
| 직원   | `/dashboard/`         | 동일                            |
| 우체부 | `/dashboard/postman/` | `/postman` → 우체부 경로로 이동 |

기존 서버가 SPA를 제공하는 `/dashboard` 범위를 유지해 백엔드 수정 없이 경로를 분리했습니다. 짧은 별칭은 Vite 개발 서버에서만 제공합니다. 운영에서도 `/upload`, `/postman`을 쓰려면 별도 호스팅 경로 설정이 필요하며 이번에 배포하지 않습니다. 이전 `#/volunteer/home`, `#/postman/home`, 직원 업무/상세 해시는 계속 열립니다. 역할 전환·뒤로/앞으로 이동을 처리하고 시연 도구의 새 탭 링크로 세 화면을 함께 열 수 있습니다.

봉사자·우체부는 기존 세로형 모바일 UI, 페이지 묶기·미리보기·초안·파일 선택·합성 이미지·작성 가이드를 사용합니다. 주요 버튼과 모바일 입력은 48px 높이로 표시합니다. 공통 `PageEditor`는 파일 입력을 `EditablePage[]`로 변환하고 `PrototypePageEditor`가 기존 `Page[]`와 호환되게 연결하므로 향후 카메라 입력도 같은 페이지/업로드 서비스에 연결할 수 있습니다. 실제 카메라·앱 패키징·PWA는 추가하지 않습니다.

### 업로드와 불러오기

- 봉사자에게서 편지 묶음 등록 시 편지 ID를 생성하고 업로드 후에도 그대로 사용합니다. 같은 초안 ID 묶음은 한 번만 접수되며 반복 전송은 같은 접수 폴더/편지 ID를 반환합니다. `Folder.submissionKey`가 접수 영수증을 해당 요청과 연결합니다. 다른 봉사자가 동시에 접수해도 자신의 완료 화면에 다른 묶음이 표시되지 않습니다.
- 접수 성공 시 폴더와 페이지를 저장하고 OCR/AI 대기 작업을 생성합니다. 완료 화면의 접수 묶음·편지 ID는 초안의 영수증으로 저장되어 새로고침 후에도 유지됩니다. 직원은 업로드 직후 같은 데이터를 조회할 수 있습니다. 분석은 불러오기 버튼과 별개로 기존 서비스에서 진행합니다.
- 직원의 **새 접수 편지 불러오기**는 저장된 묶음/편지를 조회합니다. **새 답장 불러오기**도 우체부가 이미 제출한 답장/수정본을 조회합니다. 편지·폴더·답장·분석 작업을 생성하거나 다시 실행하지 않습니다.
- `DemoState.inbox`에 확인한 폴더 ID와 답장 ID별 확인 버전을 저장합니다. 조회 결과의 링크와 새 접수/수정본 표시를 제공하고 확인한 데이터는 다음 조회에서 다시 새 데이터로 세지 않습니다. 전체 목록에서는 계속 보입니다. 자동 갱신은 유지하므로 버튼을 눌러야만 데이터가 보이는 별도 사본 목록은 없습니다.
- 답장 v1을 확인했어도 재제출한 v2는 새로운 수정본으로 표시합니다. 늦은 v1 확인 요청이 v2를 확인 처리하지 못합니다. 폴더는 ID와 접수 시각이 일치하는 조회 결과만 확인 처리합니다. 초기화하면 확인 기록도 초기 시연 상태로 돌아갑니다.
- 합성 샘플 생성은 접힌 **시연 도구 → 합성 접수 5통 생성 / 합성 답장 4통 생성**으로 옮겼습니다. 업무 화면의 불러오기 버튼과 분리했으며 이전 샘플 생성 명령은 개발 도구에서 재사용합니다.

### 분류·자율 선택·답장 검수

직원이 일반 확정한 편지는 모든 시연 우체부가, 고위험 확정 편지는 시연 우체부 라가 선택할 수 있습니다. 답장 불필요 결정은 전달하지 않습니다. 선택 즉시 사본과 답장 등록을 제공하며 중복 선택 잠금을 유지합니다. 직원 선택 현황은 공개·선택 시각·답장 진행을 조회합니다.

우체부 답장은 선택한 원 편지 ID·우체부 ID에 자동 연결합니다. 새 답장 ID와 입력 버전의 OCR/AI 대기 작업으로 즉시 직원 접수 목록에 나타납니다. 수정 요청은 같은 우체부의 내 답장에 반영하고 재제출은 같은 답장 ID의 다음 버전으로 저장합니다. 이전 사본·피드백·검수 이력과 직원 통과 버전을 유지합니다. 반려는 원 편지를 다른 우체부가 다시 선택할 수 있게 합니다. 직원 통과는 발송 대기이며 실제 발송을 하지 않습니다.

직원의 원 편지 분류와 답장 최종 검수는 기존의 독립된 메뉴/상태를 유지합니다. AI 완료·시간 경과가 직원 분류/통과를 대신하지 않습니다. 현재 7일은 프로토타입의 검토 기한 시연값으로 표시만 바꾸며 자동 공개하지 않습니다. 운영의 공개 시점·보관 만료 정책은 별도 협의 대상입니다.

### 공유 범위

`ongi.prototype.v1` localStorage와 `storage` 이벤트, `useSyncExternalStore`를 재사용합니다. 같은 출처(프로토콜·호스트·포트)의 동일 브라우저 프로필 탭에서만 공유됩니다. 예를 들어 `localhost`와 `127.0.0.1`은 서로 다릅니다. 서로 다른 기기·브라우저·프로필의 공통 DB가 아닙니다. 브라우저가 Web Locks를 지원하면 탭 간 명령을 직렬화합니다. 저장 한도/실패 안내도 유지합니다.

| 대상                                 | 보관·갱신 방식                                                                   | 보장하지 않는 것                                                                                          |
| ------------------------------------ | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 제출된 폴더·편지·답장·분석/검수 이력 | 공통 업무 키와 Repository를 서비스로 구독. 같은 출처/프로필의 탭에 반영          | 다른 기기/브라우저/프로필 공유, 실제 서버 동시성·권한                                                     |
| 미제출 답장 초안                     | `ongi.prototype.reply-drafts`를 `useStoredState`로 읽고 해당 탭의 초안 맵을 저장 | `storage` 이벤트 구독·Web Locks·자동 병합. 두 탭 동시 편집 시 다른 초안을 덮을 수 있으므로 한 탭에서 편집 |
| 봉사자 미전송 초안                   | `ongi.prototype.volunteer-draft`에 보관                                          | 제출 데이터와 동일한 동기화·읽기 오류 보호. 초안도 한 탭 편집 권장                                        |

Web Locks가 없는 브라우저는 한 탭 시연만 지원합니다. 공통 업무 키의 읽기/JSON/마이그레이션/저장 오류는 [저장소 복구](letter-prototype.md#저장-데이터-보존과-복구)로 차단하지만 별도 초안 키에 같은 보호를 적용한 것은 아닙니다. 다중 기기 공유와 원자적 선택 잠금은 실제 백엔드·공통 DB 연결 후 검증해야 합니다.

시연 로그인은 실제 인증이 아닙니다. 역할별 화면이 같은 저장 계정 정보를 지우지 않도록 현재 저장값과 해당 역할 변경을 병합합니다. 새로고침 시 유지 여부는 시연 로그인 유지 선택을 따릅니다. 실제 휴대폰·비밀번호나 실제 편지·개인정보를 사용하지 않습니다.

저장 형식은 3을 유지합니다. 이전 시연 상태에 `inbox`가 없으면 기존에 보이던 데이터는 확인된 상태로 이전합니다. 편지·답장·회의·분류·분석 작업은 보존합니다. 이후 접수/수정본부터 새 확인 상태를 추적합니다. 이전 코드에서 이미 접수됐지만 `submissionKey`가 없는 과거 요청은 새 영수증을 추정하지 않고 기존 접수 확인을 안내합니다.

## 아직 안 되는 것

실제 인증·공통 DB·외부 파일 저장·다른 기기 동기화·OCR·AI·RAG·실제 알림/발송은 없습니다. 모든 분석은 업로드 파일 내용을 읽지 않는 합성 결과입니다. 실제 파일·개인정보를 브라우저 영구 저장소에 넣으면 안 됩니다. 최종 Figma 디자인·카메라 원근 보정/실물 기기 튜닝·앱/PWA·배포는 후속입니다.

## 관련 코드·API

화면은 공통 [서비스 인터페이스](../../apps/dashboard/src/features/prototype/service.ts)를 사용합니다. 기존 업로드·접수 조회 외에 분류·보류 편집/해제·정밀 지정·회의·자율 선택/포기·답장 검수·처리 재시도·시연 도구·저장소 복구도 같은 경계로 연결합니다. `useTask`는 비동기 함수만 실행하며 Mock 명령 객체를 받지 않습니다. 화면에 Repository를 노출하지 않습니다. 기존 UI 배치·조회용 순수 함수·저장 형식·업무 전이는 유지합니다.

- `data-service.ts`: `PrototypeDataService`의 Mock 구현. `uploadBatch`, `listFolders`, `loadNewLetters`, `getLetter`, `getProcessingStatus`, `classify`, `listAvailableLetters`, `requestLetter`, `submitReply`, `loadNewReplies`, `acknowledgeIntake`, `reviewReply`를 제공합니다. 기존 모델/명령을 재사용한 프론트엔드 계약이며 실제 HTTP 명세가 아닙니다.
- `repository.ts`: 영구 저장·snapshot·subscribe·execute와 읽기 전용 `refresh`. `useIntake.ts`는 조회/확인과 로딩·오류·조회 결과만 관리합니다.
- `model.ts`, `transitions.ts`, `fixtures.ts`, `migrations.ts`: 초안 ID 보존·묶음 중복 방지·확인 기록·이전 데이터 보존. 기존 직원 분류/답장 검수 규칙을 재사용하며 일반 편지 선택에는 직원 승인이 없습니다. `selection.ts`에서 기존 대기의 안전한 복원과 불명확 기록 조회를 담당합니다.
- `service.ts`: `PrototypeDataService`와 프론트엔드 입력 타입. `Command`·Repository·Mock 구현을 참조하지 않는 애플리케이션 계약입니다.
- `mock-service.ts`: 기본 Mock 구성. 기존 Repository·비동기 처리 서비스를 만들고 `data-service.ts` 어댑터로 연결하는 단일 구성 지점입니다. 저장소 속성 접근 거부도 이전 복구 보호를 유지합니다.
- `PrototypeContext.tsx`: 기본 Mock 서비스 또는 `PrototypeProvider service={adapter}`로 주입한 서비스를 사용합니다. snapshot·저장 오류·처리 오류를 서비스로 구독하며 `useTask`는 서비스 호출 함수의 로딩/오류/완료만 관리합니다. Provider는 저장 오류 중 처리 구독을 중지하고 정상 재조회 후 재개합니다.
- `features/volunteer/VolunteerPage.tsx`, `features/postman/PostmanPage.tsx`: 기존 업로드 UI를 서비스/영수증에 연결합니다. `IncomingLettersPage.tsx`, `ReplyReviewPage.tsx`는 조회/확인 표시를 사용합니다.
- `app/router.ts`, `app/App.tsx`, `vite.config.ts`: 역할 진입·이전 주소 호환·개발 별칭·시연 도구/세션. `styles.css`는 기존 토큰과 모바일 레이아웃을 유지합니다.
- 실제 연동은 승인된 대시보드 API를 사용하는 `PrototypeDataService` 구현체를 Provider에 주입하는 위치입니다. Mock 내부 Repository를 실 API로 바꾸는 것이 필수는 아닙니다. API 응답은 해당 어댑터의 공통 캐시에 반영하고 snapshot/subscribe로 화면에 알립니다. 조회/polling/SSE/WebSocket 구현은 어댑터의 processing 포트 뒤에 둡니다. 확인되지 않은 API 주소를 만들거나 기존 업무 경로 차단을 우회하지 않습니다.

### 서비스 경계와 교체 절차

| 영역        | 서비스 계약                                                                        | 현재 구현                                                                                |
| ----------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 공통 조회   | `getSnapshot`, `subscribe`, `getNewIntake`, 기존 폴더/상세/접수 조회               | 기존 공통 snapshot과 순수 조회 함수를 유지. 조회로 업무 데이터/분석 작업을 생성하지 않음 |
| 직원 분류   | `classify`, `updateHeld`, `resumeReview`, `requestDetailedReview`                  | 기존 명령 검증·보류 차단·사본 확인·버전 검증 재사용                                      |
| 회의        | `startMeeting`, `saveMeetingDecision`, `finishMeeting`                             | 기존 안건·담당자·재논의·일반 전환 유지                                                   |
| 우체부·답장 | `requestLetter`, `releaseLetter`, `submitReply`, `reviewReply`                     | 일반 즉시 선택·잠금, 수정본·피드백, 반려 후 선택 해제 유지                               |
| 처리        | `processing.getStatus/subscribeStatus/getError/subscribeErrors/start/resume/retry` | 기존 Mock 처리·이벤트 어댑터로 위임. 조회·재연결을 분석 실행으로 해석하지 않음           |
| 복구        | `recovery.getError/getWarning/refresh`                                             | 이전 오류 보호 유지. 정상 값 재읽기 전 업무 저장 차단                                    |
| 시연 전용   | `demo.importLetters/importReplies/advanceTime/reset`                               | 명시적 합성 생성·시간·초기화. 운영 서버의 초기화/AI 실행 API로 매핑하면 안 됨            |

실 API 어댑터는 `getSnapshot`에 안정적인 캐시 객체를 반환하고, 응답·이벤트·충돌 후 캐시를 갱신하여 `subscribe`를 알립니다. 화면에서 부르는 순수 필터·폴더 통계는 이 캐시를 조회합니다. 서버가 전체 `DemoState`를 한 번에 반환해야 한다는 계약이 아닙니다. 초기 조회·페이지 나눔·인증 만료·오프라인·재연결 계약은 통합 전 협의가 필요합니다. 현재 저장소 복구 화면은 Mock 전용이며 운영 네트워크/인증 안내로 확정하지 않습니다. 실 API 어댑터에서 시연 전용 동작은 지원 불가로 거절하고 실제 서버에 전송하지 않아야 합니다.

내부 `processingTick`·업무 명령 변환은 `data-service.ts`와 Mock Worker 뒤에만 남습니다. 저수준 Repository/상태 전이 테스트는 계속 직접 접근합니다. 시연 로그인·미전송 초안의 `useStoredState`, 합성 계정/이미지/가이드라인 fixture는 기존 범위로 유지하며 이번 API 경계가 실제 인증·콘텐츠 API까지 구현한 것은 아닙니다.

### 백엔드 담당자와 협의 필요

| 계약           | 합의할 내용                                                                                                                                                                                                                |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 경로·인증      | 실제 `/v1/dashboard` 업무 명세·객체 권한·직원/우체부 identity. PRD의 제안 주소를 구현된 API로 취급하지 않음                                                                                                                |
| ID·접수        | 서버 UUID와 표시 코드, 폴더/편지/페이지/원 편지/답장 연결, 묶음 멱등 키와 재요청 영수증                                                                                                                                    |
| 상태 매핑      | 기존 서버 분석 `queued/running/completed/failed/blocked`와 화면 `pending/processing/completed/failed/skipped`는 별도 매핑 필요. `blocked`를 정상 추천·승인으로 바꾸지 않음. OCR 작업/페이지 상태도 해당 기존 명세별로 확인 |
| 분석 결과      | 서버 risk/replyNecessity/rewrite 독립 결과·부분 실패·가이드 미등록과 화면 추천의 매핑. null 신뢰도 유지                                                                                                                    |
| 버전·근거      | 원 편지/답장·OCR/분석/가이드 버전, 페이지·문자 범위·인용문/조항 참조, 직원 확인과 오래된 결정 거절                                                                                                                         |
| 분류·회의·선택 | 직원 최종 결정, 보류 전달 차단, 고위험군 담당자 결정, 서버의 원자적 일반 선택 잠금·포기·반려 해제                                                                                                                          |
| 답장 피드백    | 수정 항목 ID와 추가 메시지 분리, 동일 우체부 재제출·이전 버전·통과 버전 보존, 통과와 실제 발송 구분                                                                                                                        |
| 저장·이벤트    | 비공개 이미지 열람, 조회 확인의 직원별/공통 범위, 페이지 나눔·집계, 이벤트 순서/재연결·오류/충돌 응답                                                                                                                      |

현재 입력 타입은 프론트엔드 계약입니다. 서버 DTO·상태·근거를 이 타입으로 변환하는 책임은 API 어댑터에 있으며 기존 모델을 임의로 서버 스키마에 맞춰 변경하지 않았습니다. 실제 업무 API·DB·OCR/AI 호출은 추가하지 않았습니다.

## 검증 방법

아래는 기능별 재현 방법이며 실행 성공 기록은 각 변경 당시의 결과입니다. 이번 문서 정리에서 기능 테스트·브라우저·빌드를 재실행한 것은 아닙니다. 최신 합성 검증 범위와 실제 API/운영 미검증 사항은 [프로토타입 검증 구분](letter-prototype.md#검증-방법)을 참조하세요.

`browser-service-flow.mjs`의 기본 세 시나리오는 유지하며 명시적 인자로 `browser-smoke.mjs browser-details.mjs browser-processing.mjs`를 전달해 이미지 파일/교체·삭제·품질 안내·직원/우체부 흐름·OCR/AI 재시도를 같은 격리 환경에서 확인할 수 있습니다. 상세 검사는 기존처럼 smoke 이후 실행합니다. 기존 검사 본문은 수정하지 않습니다.

`data-service.test.ts`는 서비스만 사용한 전체 여정·상태/처리 구독·재시도·시간 정책·오류 복구와 UI 경계 검사를 추가합니다. AST 검사로 React 화면/공개 계약의 Repository·Mock 어댑터·내부 명령 의존이 다시 생기는 것을 차단합니다. `browser-service-flow.mjs`는 기존 역할 연결·전체 시연·빠른 확인 브라우저 스크립트의 주소만 격리 포트로 바꿔 새 임시 Chrome 프로필에서 실행합니다. 기존 검사를 삭제하지 않으며 개인 브라우저 시연 키를 사용하지 않습니다. 저장소 보존의 기존 `browser-storage-recovery.mjs`도 별도로 유지합니다.

`node --import tsx --test apps/dashboard/test/prototype.test.ts apps/dashboard/test/processing.test.ts apps/dashboard/test/mailboxes.test.ts apps/dashboard/test/workflow-views.test.ts apps/dashboard/test/role-data-flow.test.ts`: 33개 통과. 새 5개는 업로드 ID/페이지/영수증·중복 방지, 조회가 업무 데이터/작업을 만들지 않음, 독립 저장소 인스턴스 간 확인 공유, 보류/잠금/수정본 확인 버전, 읽기 실패, 이전 상태 이전과 역할 경로를 검사합니다.

격리된 Chrome 9227과 기존 Vite에서 `node apps/dashboard/test/browser-role-flow.mjs`를 실행합니다. **개인 브라우저 프로필에는 실행하지 마세요.** 임시 프로필의 시연 키만 초기화합니다. 직원 PC 탭과 봉사자/우체부 390px 탭에서 3통(첫 편지 2장) 등록 → 즉시 직원 표시 → 조회 반복/동일 ID 확인 → 완료 새로고침 → 보류/일반 확정 → 우체부 즉시 선택/중복 잠금 → 두 장 답장 제출 → 직원 조회/분석/수정 요청 → 같은 우체부 재제출 → 재조회/분석/직원 통과 → 발송 대기와 분류 이력 보존을 확인합니다. 실 API/DB 호출 없이 수행합니다.

기존 브라우저 흐름도 샘플 생성을 별도 개발 도구로 실행하도록 유지합니다. 전체 검사·빌드·보존 결과는 [변경 기록](../changes/2026-11-17-role-data-flow.md)에 있습니다.

## 다음 작업

운영 인증·객체 권한·입력 버전·중복 요청 계약을 확정한 뒤 서버 API/DB 어댑터를 연결합니다. 다른 기기 동시 선택과 네트워크 오류·재연결은 실제 계약 연결 후 검증합니다. Figma와 카메라는 기존 역할 UI/입력 어댑터를 교체하는 범위로 진행합니다.

## 2026-11-18 공유 MVP 연결

명시적 MVP 모드의 실제 서버 연결을 추가했습니다. 기존 Mock/AI 테스트 계약과 구분하며 [업무 서버 기능](mvp-backend.md)과 [설정·보관·제한](../MVP_BACKEND.md)을 참고하세요. 원격 DB 적용과 외부 호출은 별도 검증입니다.

## 분리 배포 준비

Vercel·Railway·Supabase 공유 환경용 설정과 문서·검사 코드를 추가했습니다. 실제 배포는 아직 하지 않았습니다. [최초 설정](../DEPLOYMENT_TOMORROW.md)과 [수정·복구](../DEPLOYMENT.md)를 참고하세요. 기존 로컬/Mock 실행도 유지합니다.

## 2026-11-21 ~ 11-22 공통 웹 내장 카메라 촬영 플로우 및 모바일 앱웹 레이아웃

- `/dashboard/upload/` 최상위 래퍼(`volunteer-app-shell`)에 `100dvh`·`env(safe-area-inset-*)`·모바일 폭(`max-width: 440px`) 반응형 구조를 적용했습니다.
- 도메인·API 의존성이 없는 공통 카메라 모듈(`apps/dashboard/src/shared/camera/`: `CameraCaptureFlow`, `useCameraCaptureFlow`, `CameraViewfinder`, `useCameraStream`, `frameAnalysis`)을 분리해 봉사자(`/dashboard/upload/`)의 **고민 편지 촬영하기**와 우체부(`/dashboard/postman/`)의 **답장 촬영하기**에서 동일하게 재사용합니다.
- 촬영 버튼 클릭 → 풀스크린 웹 뷰파인더(`getUserMedia`) → 실시간 가장자리·선명도·조도·손떨림 검사 → 셔터 촬영 후 **다음 장이 있나요?** 확인 시트(이어 찍기 / 다시 찍기 / 묶어서 저장) → `onSave(photos)` 콜백 저장 순서로 동작합니다.
- 촬영 사본은 브라우저 메모리 JPEG DataURL로만 다루어 기기 앨범에 저장하지 않으며, 카메라 권한 거부·미지원·HTTP 환경에서는 **파일로 등록하기** Fallback으로 기존 `PrototypePageEditor`를 사용할 수 있습니다.
- **아직 안 되는 것**: 원근 보정 크롭, 실제 iOS/Android 실물 기기 조명별 임계값 현장 튜닝은 후속 작업입니다.
- **검증**: `node --import tsx --test apps/dashboard/test/camera-analysis.test.ts`로 합성 프레임 선명도·가장자리·조도·움직임 판별 6개 테스트를 확인했습니다.

# 모바일 업로드 간소화

봉사자와 우체부의 사진 업로드는 업무 의존성이 없는 공통 `PageEditor`를 사용한다. MVP는 JPEG/PNG·10장·장당 10MiB 제한과 사진 순서 변경·교체·삭제를 제공한다. 테스트 텍스트 입력은 사진 업로드 아래에서 제공하며 기존 텍스트 초안도 편집할 수 있다. 사진과 텍스트는 명시적으로 비운 뒤 전환한다. 시연용 품질·실패 도구는 모의 모드의 접힌 영역에만 표시한다.

# 역할별 진입

상단 역할 전환 헤더를 제거했다. 직원 `/dashboard/`, 봉사자 `/dashboard/upload/`, 우체부 `/dashboard/postman/` 주소로 각각 진입한다.

시연 우체부는 가·나·다·라 네 명이다. 고위험 확정 편지는 라에게 선택·답장할 수 있도록 표시하며 다른 계정의 선택 요청은 서버에서 거절한다. MVP는 인증이 없는 공유 공간으로 실제 자격이나 개인정보 접근 통제는 보장하지 않는다. DB에 라 계정을 추가하는 신규 마이그레이션을 적용해야 한다.

## 2026-11-23 우체부 앱(`/dashboard/postman/`) P-01~P-08 모바일 개편

- 상단 세그먼트 탭(`고민 편지 고르기` / `내 답장함`, 선택=흰색)으로 전환하며 편지 해시값 대신 `YY.MM.DD.` 접수 날짜와 카테고리를 표시합니다.
- **고민 편지 고르기**: 15px 카테고리 칩(선택=베이지), 텍스트 앞 2줄 카드 미리보기.
- **P-02 편지 상세 · 사본**: 모달 대신 독립 전체 화면(`✕` 뒤로가기), `텍스트`/`사본` 세그먼트 탭, **`내 답장함에 담기`** 버튼.
- **P-02-1 담기 완료 모달**: 선택한 편지가 `내 답장함`으로 이동함을 안내하고 **`내 답장함으로 가기`** 제공.
- **P-04 내 답장함**: 수정 요청(연한 빨강 카드·`수정 요청` 배지·사유 항목 및 추가 안내·`고민 다시 보기`) → 작성 중(흰색 카드·베이지 `작성 중` 배지) → 답장 완료 순으로 정렬합니다.
- **P-05 작성 가이드라인 (`PostmanGuidelineView.tsx`)**: Figma(`node-id=972-851`) 디자인을 반영한 독립 전체 페이지로 전환했습니다.
- **P-06~P-08 답장 촬영·확인·전송 완료 (`PostmanReplyReviewView.tsx`, `PostmanReplyCompleteView.tsx`, `postman/draftStorage.ts`)**:
  - `내 답장함`에서 **`답장 촬영 · 전송하기`** 또는 **`다시 촬영 · 재전송하기`**를 누르면 임시 저장된 답장 사진이 없을 때 공통 카메라(`CameraCaptureFlow`, P-06)가 바로 열립니다.
  - 카메라에서 1장 또는 여러 장을 저장하면 전체 화면 **P-07 답장 확인 · 보내기**(`답장 1통({N}장 분량)을 보낼까요?` / `{YY.MM.DD.} 고민 편지에 연결돼요`)로 이동합니다.
  - P-07은 V-04와 같은 3열 썸네일 그리드를 제공하며, `✕`로 개별 장 삭제, 장 탭 → **크게 보기 · 다시 찍기**(해당 장만 제자리 교체), **`＋ 더 찍기`** → **P-06-2(이 답장에 장 추가)** 이어 찍기 모드로 연결됩니다.
  - 미전송 답장 사진은 봉사자 V-04/V-06과 동일하게 IndexedDB + Web Crypto AES-GCM으로 기기 내 암호화 임시 보관되며, 전송 중 전체 화면 로딩(`PostmanSendingView`)·전송 실패 시 재시도 모달(임시 보관 유지)·성공 시 즉시 삭제 후 **P-08 답장 전송 완료**(`PostmanCompleteView`: 가벼운 축하 애니메이션, 편지 코드 비노출·`MM.DD. 편지 답장 · N장 · MM.DD 제출` 요약, `처음으로 돌아가기` / `다른 고민 편지 고르기` → P-01)로 이동합니다.
- **14일 미열람 자동 포기**: 편지 상세 열람 시 `openLetter`로 `lastOpenedAt`을 기록하고, 14일 미열람 시 자동으로 `available`로 반환합니다.
- **아직 안 되는 것**: 기존 브라우저 E2E 스크립트(`browser-smoke.mjs`, `browser-role-flow.mjs` 등)의 새 우체부 UI 셀렉터 정렬과 실물 기기 조명별 카메라 임계값 현장 미세 조정은 후속 작업입니다.
