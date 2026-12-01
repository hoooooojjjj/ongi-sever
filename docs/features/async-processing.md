<!-- feature: {"id":"async-processing","title":"비동기 OCR·AI 처리 상태 시연","owner":"대시보드","status":"개발 중","paths":["apps/dashboard/src/features/prototype/processing-model.ts","apps/dashboard/src/features/prototype/processing.ts","apps/dashboard/src/features/prototype/mock-processing-service.ts","apps/dashboard/src/shared/ui/ProcessingStatus.tsx","apps/dashboard/test/processing.test.ts","apps/dashboard/test/browser-processing.mjs","apps/dashboard/src/features/prototype/PrototypeProcessingPanel.tsx"]} -->

# 비동기 OCR·AI 처리 상태 시연

## 목적

실제 OCR·AI·운영 DB를 연결하지 않고 접수 직후 사본 표시 → OCR → AI → 직원 검토 흐름을 시연합니다. 기술 작업의 완료와 직원의 최종 결정을 분리합니다.

## 현재 가능한 것

`shared/ui/ProcessingStatus.tsx`는 상태·진행률·전달받은 집계/피드백을 표시하고 `onRetry` 콜백만 호출합니다. 기능 영역 `PrototypeProcessingPanel.tsx`가 서비스의 현재 작업 상태를 읽고 직접 확인 필요/재시도 허용 조건과 요청 상태를 관리합니다. 기존 OCR·AI 실패/판독 불가·분석 중·완료 표시, OCR 유지 AI 재시도, 합성 안내 문구는 유지합니다. 공통 UI에는 서비스 hook·업무 명령·작업 조회·집계 계산을 두지 않습니다.

화면의 처리 조회·재연결·재시도는 [서비스 processing 포트](role-data-flow.md)를 사용합니다. 실제 타이머·`processingTick`과 Repository 접근은 기존 Mock 처리 서비스 안에 유지하며, 상태/오류 구독과 저장소 오류 중 중지·복구 후 재개를 그대로 연결합니다.

[단계별 편지함](letter-mailboxes.md)은 동일 비동기 작업과 저장소 이벤트를 재사용합니다. 기술 분석이 끝나도 직원 분류를 확정하지 않으며, 보류 상태는 늦은 분석 결과와 무관하게 유지합니다. 보류 해제 후 검토를 재개한 편지는 분석 진행 여부와 별개로 수동 검토 대상으로 남고 저장된 직원 카테고리를 AI가 바꾸지 않습니다.

[직원 업무 분리](staff-workflows.md) 후 목록에는 `AnalysisOverview.tsx`의 한 개 요약만 표시하며 원 편지는 AI 사전 분석, 답장은 AI 답장 검수로 이름을 구분합니다. 세부 OCR/AI 상태·진행률·재시도는 기존 상세를 유지합니다. 업무별 통계가 중복 처리 칩을 대신하고 비동기 작업/구독은 변경하지 않았습니다. 답장은 접수 현황에 즉시 나타난 뒤 분석 완료 또는 직접 확인 필요 시 별도 답장 검수 대기에 포함됩니다.

봉사자 묶음 전송은 대기 작업을 생성합니다. 접수 명령이 저장되면 폴더·고유 ID·페이지를 즉시 조회할 수 있고 OCR 텍스트와 AI 근거는 비어 있습니다. 같은 초안 ID 묶음의 중복 접수는 새 폴더를 만들지 않습니다. 직원 불러오기는 이미 접수된 데이터 조회/확인만 하며 작업을 만들거나 다시 실행하지 않습니다. 별도 시연 도구의 합성 생성은 기존 대기 작업 생성 함수를 유지합니다. [독립 역할 화면 연결](role-data-flow.md)을 참조하세요.

| 구분      | 상태값                                                                     |
| --------- | -------------------------------------------------------------------------- |
| OCR       | `pending`, `processing`, `completed`, `failed`, `unreadable`               |
| AI        | `pending`, `processing`, `completed`, `failed`, `skipped`                  |
| 직원 업무 | 기존 `Letter.status`, `Reply.status`, 직원 결정·우체부 선택·검수 버전 유지 |

편지와 답장에 `processing` 작업을 보관합니다. 고유 작업 ID·입력 버전·시작/완료 예정 시각·현재 단계·재시도 차수·오류를 저장합니다. 작업 시각은 실제 경과 시간 기준이며, 상단 +1일/+7일의 업무 기한 시연과 독립적입니다.

- OCR 완료 시에만 준비된 합성 텍스트를 표시하고 AI 완료 후에만 합성 추천·근거를 표시합니다. 신뢰도는 PRD에 따라 null/미제공입니다.
- 기본 5통은 정상, 고위험 검토 추천, 판독 불가, OCR 실패, AI 실패를 각각 시연합니다. OCR은 약 1초 뒤부터 시작하며 편지별 완료 예정 시각이 달라 약 3~12초에 걸쳐 결과가 도착합니다. 실제 이미지 내용을 분석하지 않습니다.
- OCR 실패/판독 불가는 AI를 생략하고 직원 직접 확인 대상으로 표시합니다. OCR 재시도는 새로운 작업 ID를 생성합니다. AI 실패 재시도는 성공한 OCR 텍스트와 OCR 완료 시각을 유지하고 AI 단계만 다시 진행합니다.
- 우체부 답장 제출·수정본 제출은 같은 OCR/AI 작업 구조를 사용합니다. 직원 새 답장 불러오기는 조회/버전 확인만 하며 분석은 독립적으로 진행합니다. 시연 도구의 답장 샘플 생성은 판독 불가·재작성 검토·통과 추천·AI 실패를 재현합니다.
- 폴더 집계·편지/답장 목록·상세·사이드바가 저장소 이벤트를 구독합니다. 열린 상세의 텍스트 탭·직원 메모·수정한 카테고리는 단계 변경으로 초기화하지 않습니다.
- 직원은 분석 전/실패 상황에서도 사본 직접 확인 표시와 수동 입력을 거쳐 결정할 수 있습니다. 기술 작업의 늦은 결과는 직원 상태·메모·카테고리·배정·검수 통과 버전·전달 메시지·수정 항목을 덮어쓰지 않습니다. AI 검토 항목과 직원 수정 요청 항목(`feedbackIssues`)을 분리했습니다.
- 새로고침/다른 탭/재진입은 저장된 작업 ID와 예정 시각을 재사용합니다. 오래된 작업 ID·입력 버전·시각의 응답과 완료된 작업의 반복 결과는 무시합니다. 수정본은 새 버전과 새 작업 ID를 가지며 이전 사본/분석은 읽기 전용 이력으로 남습니다.
- 초기화/서비스 종료 시 예약 타이머를 정리합니다. 이미 대기열에 들어간 오래된 작업도 대상 ID·작업 ID 검증으로 무시합니다. 저장소 읽기/마이그레이션/저장 오류는 업무 저장과 Provider의 처리 서비스를 중단하고 복구 화면을 제공합니다. 정상 저장값을 다시 읽은 뒤 작업 ID·예정 시각을 유지하며 재개합니다. 읽기 오류 중 초기 데이터나 늦은 가상 처리 결과로 기존 값을 덮지 않습니다. 자세한 복구·명시적 초기화 절차는 [프로토타입](letter-prototype.md)의 저장 데이터 보존 항목을 참조하세요. 서비스 단독 사용 시에도 저장소 재조회 성공 후 `resume`합니다.

## 아직 안 되는 것

실제 백엔드 작업 실행·상태 API·polling·SSE·WebSocket·운영 DB·OCR·AI·RAG 호출은 없습니다. 브라우저를 모두 닫은 동안 가상 작업 코드는 실행되지 않으며 다시 열 때 예정 시각으로 현재 단계를 복원합니다. 닫혀 있던 기간의 중간 애니메이션을 모두 재생하지 않습니다.

분석 결과와 텍스트는 사전에 만든 합성 자료입니다. 업로드 파일 내용에 맞는 실제 분석이나 검증된 신뢰도를 제공하지 않습니다. 자동 폐기·배정·승인·수정 요청·반려·발송은 구현하지 않습니다. 저장·역할 전환은 실제 인증이나 서버 접근 통제가 아닙니다.

## 관련 코드·API

- `processing-model.ts`: 기술 상태, 예정 시각, 단계 계산·집계. HTTP 계약이 아닙니다.
- `processing.ts`: 접수 대기 상태 생성, 결과 반영, 재시도. 직원 업무 상태는 수정하지 않습니다.
- `mock-processing-service.ts`: 타이머를 소유하는 Mock 서비스. `ProcessingSource.getStatus`는 조회만 하고 `subscribeStatus`는 변경을 알립니다. `start`/종료는 Provider 수명에 연결되며 화면별 타이머가 아닙니다. 테스트에서는 가짜 시계를 주입합니다.
- 기존 `repository.ts`의 snapshot/subscribe/execute와 `PrototypeContext.tsx`의 구독을 재사용합니다. 서비스는 저장된 다음 예정 시각에만 깨어나며 상태 조회 때문에 분석 실행 명령을 반복하지 않습니다.
- 향후 상태 API 조회/polling 또는 SSE/WebSocket 수신은 [서비스 어댑터](role-data-flow.md#서비스-경계와-교체-절차)의 processing 포트 뒤에 둡니다. 현재 `ProcessingSource`와 Repository는 Mock 내부 구현입니다. `processingTick`은 Mock 내부 명령이며 실제 OCR/AI 실행 API로 전송할 계약이 아닙니다. 서버의 `queued/running/blocked` 등과 화면 상태는 별도 매핑이 필요하며 확인되지 않은 엔드포인트는 정의하지 않았습니다.
- `ProcessingStatus.tsx`: 전달된 표시 상태·집계·콜백의 UI. `PrototypeProcessingPanel.tsx`: 기능별 상태 조회와 재시도 연결. 분석 타이머는 계속 Mock 처리 서비스만 소유합니다.
- 저장 형식은 3이며 기존 `ongi.prototype.v1` 키를 유지합니다. 이전 형식의 완료 결과는 완료 상태로 이전하고, 진행 중 샘플은 한 번 저장해 재진입마다 새 작업을 만들지 않습니다.

## 검증 방법

아래는 기능별 재현 방법이며 실행 성공 기록은 각 변경 당시의 결과입니다. 이번 문서 정리에서 기능 테스트·브라우저·빌드를 재실행한 것은 아닙니다. 최신 합성 검증 범위와 실제 API/운영 미검증 사항은 [프로토타입 검증 구분](letter-prototype.md#검증-방법)을 참조하세요.

`node --import tsx --test apps/dashboard/test/prototype.test.ts apps/dashboard/test/processing.test.ts`: 외부 호출 없는 상태·서비스 테스트 18개. 가짜 시계로 단계 순서, 독립 진행, 실패/생략, 재시도, 복원, 초기화, 저장 실패, 구버전/오래된 결과 거절을 검사합니다.

격리된 Chrome 9227과 기존 Vite 서버에서 `node apps/dashboard/test/browser-processing.mjs`를 실행합니다. 해당 임시 프로필의 시연 데이터만 초기화하므로 개인 Chrome 프로필에는 실행하지 않습니다. 봉사자 5통 접수 직후 다른 직원 탭에 표시, 단계별 텍스트/AI 도착, 상세 탭/메모 보존, 두 탭 실시간 집계, 새로고침, 판독 불가, OCR/AI 재시도, 우체부 답장과 직원 최종 결정을 확인합니다. 실제 외부 API 호출·콘솔 오류 없음.

기존 `browser-smoke.mjs`와 `browser-details.mjs`도 분석 완료를 조회해 기다리도록 갱신했고 기존 역할 흐름 회귀를 확인했습니다. 테스트의 대기는 읽기 전용 상태 조회이며 분석 실행이 아닙니다.

## 다음 작업

실제 백엔드의 작업·입력 버전·권한 계약을 확정한 뒤 조회/이벤트 어댑터를 구현합니다. 실서버의 재연결·인증 만료·이벤트 순서·요청 중복·여러 기기 충돌은 후속 검증입니다.

## 2026-11-18 API 모드

공유 MVP에서는 실제 처리 상태·서버 발급 최신 결과 확인 토큰·명시적 재시도를 사용합니다. Mock과 구분하며 [업무 서버](mvp-backend.md)를 참고하세요.

## 2026-12-01 HTTP 파일 등록 호환

합성 작업 ID도 공통 Web Crypto UUID 도우미를 사용합니다. `randomUUID`가 없는 일반 HTTP에서 `getRandomValues` 기반 UUID를 사용해 파일 등록 이후 모의 처리 시작이 실패하지 않도록 합니다. 브라우저 Mock 저장 복원은 암호화 초기화를 기다린 뒤 가상 처리를 시작하며 AI/OCR 외부 호출은 추가하지 않았습니다.
