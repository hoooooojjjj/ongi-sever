<!-- feature: {"id":"mvp-backend","title":"공유 MVP 업무 서버와 OCR·AI 연결","owner":"공동","status":"구현됨","paths":["apps/api/src/modules/dashboard/mvp/","apps/dashboard/src/features/prototype/mvp-guidelines.ts","apps/dashboard/src/features/prototype/api-mode.ts","apps/dashboard/src/features/prototype/api-service.ts","apps/dashboard/src/features/prototype/MvpPageEditor.tsx","apps/dashboard/src/features/prototype/MvpIntakePage.tsx","apps/dashboard/src/features/prototype/MvpAnalysisPanel.tsx"]} -->

# 공유 MVP 업무 서버와 OCR·AI 연결

## 목적

인증 없는 하나의 공유 테스트 공간에서 실제 사진/텍스트 접수와 직원·우체부 업무 흐름을 서버에 보존합니다. 사용자 승인에 따라 인증은 생략하며 기존 일반 실행에서는 차단을 유지합니다.

## 현재 가능한 것

전문 상담가 답장·외부 기관 연계 회의 결정은 고위험 available로 연결한다. 이전 resolved 건은 최근 종료 회의의 결정과 선택자 부재를 확인한 뒤 선택을 허용하며 기존 active claim·계정·제외 잠금을 유지한다.

`recordMeeting`은 직원이 편지 한 통의 회의 결과를 즉시 확정하는 명령입니다. 기존 회의 테이블에 한 편지의 종료 기록을 남기고, 편지 상태·논의 차수·이력을 같은 트랜잭션에서 갱신합니다. 재논의의 사유·다음 할 일과 메모는 선택사항이며 기존 결정 필드의 형식은 유지합니다. 기존 `startMeeting`·`saveMeeting`·`finishMeeting` 계약은 진행 중인 옛 회의 복구용으로 유지합니다. [변경 기록](../changes/2026-11-30-meeting-per-letter.md)과 [Figma 흐름 반영](../changes/2026-11-30-meeting-figma-flow.md)을 참고하세요.

텍스트 접수도 기존 답장 필요성 호출에서 받은 키워드를 편지에 저장한다. 기존 OCR/직원 라벨이 있으면 유지하며, 신뢰도가 없을 때 고위험 의심에 임의 82%를 저장하지 않는다. 실행 결과 output에는 선택적 keywords 필드가 추가된다.

직원이 답장 불필요를 확정하면 `discardedAt`을 기록합니다. 6개월 안에 복원하면 미분류 상태로 돌아가며, 6개월 후 Worker가 원본 이미지를 제거하고 편지·문서·분석 실행·편지 이벤트를 DB에서 삭제합니다. 답장/선택 기록이 있거나 폐기 시각을 알 수 없는 과거 항목은 자동 삭제하지 않습니다. 원격 DB에는 `202611300001_discard_retention.sql`과 `202612010001_discard_six_month_retention.sql`을 순서대로 적용해야 하며, 실제 원격 삭제는 이 저장소 작업에서 실행하지 않았습니다.

관계별 업무 테이블, 원문 버전, 작성 회차, 답장 수정본, 행 버전 충돌 검사, 활성 선택 중복 방지, 요청 중복 방지, 회의/접수 확인, 원 사연과 답장의 이미지/임시 텍스트 입력을 구현했습니다. 기존 OCR 작업을 재사용하고 전사문을 별도 보존합니다. 실제 판단은 기존 필요성·고위험·재작성 코드를 Gateway로 호출하며 기존 테스트 API는 미저장을 유지합니다. 직원 폐기 확정 편지의 6개월 보관 예외를 제외한 다른 업무 자료는 자동 삭제하지 않습니다. 기본 Mock과 HTTP/캐시 어댑터를 분리합니다.

## 아직 안 되는 것

원격 DB 적용·실제 외부 OCR/AI·배포는 자동 실행하지 않습니다. 인증·실제 발송·공식 가이드·RAG·카테고리 AI는 없습니다(웹 내장 카메라 촬영 UX는 [모바일 웹 내장 카메라 촬영](camera-capture.md)과 [우체부 모바일 앱](postman-mobile.md)으로 연결됨). 전체 캐시 조회는 소규모 테스트용이며 대규모 조회 성능을 검증하지 않았습니다.

## 관련 코드·API

`apps/api/src/modules/dashboard/mvp`, `apps/dashboard/src/features/prototype/api-service.ts`, `/v1/dashboard/mvp/*`. 자세한 [실행·데이터·정리 안내](../MVP_BACKEND.md)를 참고하세요.

## 검증 방법

`npm test`의 로컬 PostgreSQL 업무 흐름·동시성·버전·OCR 스냅샷·기본 차단 검사를 실행하고 `npm run finish`로 기존 회귀·문서·빌드를 확인합니다. 외부 호출은 하지 않습니다. 실제 브라우저/외부 검증 여부는 변경 기록에 별도로 기록합니다.

## 익명 우체부 시연 식별자 (2026-12-07)

새 우체부 브라우저는 로그인 없이 `anonymous-postman:<UUID>` 형식의 식별자를 로컬에 보관하고 기존 `postmanId`·`actor` 입력 계약으로 편지 선택과 답장 제출을 요청합니다. 서버는 형식이 맞는 익명 식별자만 우체부 역할로 받아들이며, `202612070001_anonymous_postman.sql`은 첫 기록 시 해당 식별자를 `service_actors`에 등록해 기존 외래 키를 유지합니다. 기존 시연 우체부 네 명의 기록은 보존합니다. 고위험 편지의 전문 우체부 제한은 그대로입니다.

이 식별자는 브라우저별 업무 연결용이며 인증·본인 확인 기능이 아닙니다. 새 프론트엔드는 이 마이그레이션과 새 API 코드가 적용된 뒤에 배포해야 합니다. 원격 DB 적용은 별도 작업입니다.

## 다음 작업

원격 테스트 DB 적용 후 제한된 사진으로 실제 OCR·AI를 확인하고 사용자 테스트합니다. 데이터가 늘어나면 조건부 조회 저장소와 화면별 페이지 캐시를 연결합니다. 인증과 공식 정책은 별도입니다.

## 분리 배포 준비

Vercel·Railway·Supabase 공유 환경용 설정과 문서·검사 코드를 추가했습니다. 실제 배포는 아직 하지 않았습니다. [최초 설정](../DEPLOYMENT_TOMORROW.md)과 [수정·복구](../DEPLOYMENT.md)를 참고하세요. 기존 로컬/Mock 실행도 유지합니다.

## 2026-11-23 우체부 열람 시각 기록 및 14일 미열람 자동 포기

- `domain.ts`와 `api-service.ts`에 `openLetter` 명령과 `lastOpenedAt` 기록을 추가했습니다.
- `claimed` 상태 편지가 마지막 열람(`lastOpenedAt ?? selectedAt`)으로부터 14일 이상 경과하면 명령 실행 전 `expireUnopenedClaims`가 자동으로 `available` 상태로 반환하고 `자동 포기` 이력을 기록합니다.
- **미완료**: 주기적 백그라운드 크론 만료(명령이 없을 때도 실시간 만료)는 후속입니다.

## 2026-11-26 편지 분류 확정 시 레거시 `category` 누락 오류 수정

- `api-service.ts`의 `classify` 호출에서 `category`, `memo`, `riskSignal`이 `undefined`로 전달될 때 기본값(`"기타"`, `""`, `""`)이 덮어씌워져 JSON 직렬화 시 누락되던 문제를 수정했습니다.
- `domain.ts`의 `commands.classify` 스키마에서 레거시 `category` 필드에 `.default("기타")`를 적용해 캐시된 구버전 클라이언트 요청에서도 `INVALID_MVP_REQUEST`가 발생하지 않도록 호환성을 보강했습니다.

## 2026-11-26 워커·스냅샷 DB 폴링 1단계 최적화

- `SupabaseMvpStore.hasPendingWork()`를 추가해 `service_runs` 기존 인덱스(`service_run_queue`)로 대기/실행 작업 여부를 먼저 확인하고, 유휴 시 전체 `service_snapshot()` 호출을 생략합니다.
- `MvpWorker`는 이미 `ocrJobId`가 발급된 OCR 작업이 `queued`/`processing` 상태일 때 `service_commit()` 없이 읽기 전용 상태만 확인해 불필요한 버전 증가(`MVP_VERSION_CONFLICT`)와 DB 쓰기를 방지합니다.
- `MvpWorker` 유휴 백오프(최대 30초)와 `intake`/`submitReply`/`retry` 시 즉시 깨우기(`wake`), `MvpService.snapshot()` 동시 읽기 합치기(in-flight coalescing), 프론트엔드 동적 폴링 주기(처리 중 3초 / 유휴 15초)를 적용했습니다.

## 2026-11-30 OCR 회신 주소 기반 표시 인덱스 및 주소 미기재 폐기 추천

- `MvpWorker`가 고민 편지 이미지 OCR 완료 시 페이지별 `senderAddress`·`senderPostalCode`를 병합해 `MvpLetter`에 저장하고, 내부 UUID(`letter.id`)와 1:1로 연결된 `displayIndex`(`{주소}({우편번호})`, `W-`/`R-{공백제거주소}-{우편번호}-{YYMMDD·HHmm}`)를 함께 영속화합니다. 우편번호가 없으면 우편번호 구간을 생략합니다.
- 고민 편지 이미지 OCR이 정상 완료되었으나 회신 주소가 없는 경우 `addressStatus: "missing"`으로 기록하고 `주소 미기재` / `W-주소미기재-{UUID앞4자리}-{YYMMDD·HHmm}`으로 표기하며, 고위험 의심(`risk`)이 아닌 경우 AI 사전 분석을 폐기 추천(`analysis.kind = "unnecessary"`)으로 연결합니다. 고위험 의심과 겹치면 `risk`를 유지하면서 상세 화면에 회신 주소 미기재 안내를 표시합니다.
- 우체부 답장·임시 텍스트·OCR 판독불가/실패 건은 주소 미기재 폐기 추천 대상에서 제외하며, 자동 폐기하지 않고 직원이 최종 확정합니다.
- 고민 편지의 `analysis.confidence`는 고위험 신호 분석과 답장 필요성 분석 신뢰도의 반올림 평균값으로 저장하며 최대 99%로 상한을 적용합니다.
- `MvpWorker`와 `domain.ts`는 11개 표준 카테고리 체계를 지원하며, AI가 추출한 표준 카테고리를 `letter.category`와 `letter.keywords`에 동기화하고 직원의 자유 라벨 입력도 그대로 보존합니다.
- 우체부 편지 담기(`selectedAt`) 기준 21일(3주) 이상 미작성 시 `domain.ts` 및 `service.ts`(`snapshot` 조회 시)에서 `available`로 자동 반환하고 이전 우체부 식별자를 이력에 기록합니다.
- 우체부가 작성 필요한 편지(`claimed`, `assignment_pending`, `revision`)를 4통 보유한 경우 추가 `claim`을 `MVP_POSTMAN_CLAIM_LIMIT`으로 차단합니다.
- `MvpWorker`는 OCR 출력/일시 오류(`GEMINI_INVALID_OUTPUT`, `MVP_OCR_INCOMPLETE` 등)와 AI 분석 출력/근거/일시 오류(`ANALYSIS_INVALID_OUTPUT`, `ANALYSIS_INVALID_EVIDENCE`, `ANALYSIS_PROVIDER_ERROR`, `ANALYSIS_NETWORK` 등)에 대해 세대당 최대 1회 자동 재시도를 수행하며, 2회 실패 시 `failed`로 남겨 직원이 수동 `retry`할 수 있게 합니다.

## 2026-12-01 촬영·파일 입력 호환

카메라와 파일 입력은 브라우저 내부 ML 검출·모서리 수정·JPEG 품질 확인을 거친 뒤 기존 `/assets`와 업무 명령으로 제출합니다. 공개 `/config`의 장수·파일 제한을 화면에서 읽고 카메라 기본 상한은 10장입니다. HTTP·구형 브라우저의 요청 ID는 공통 UUID 도우미로 생성합니다. API 인증·비밀키·DB·AI 내부 모듈은 변경하지 않았으며 실제 외부 OCR/AI 검증은 포함하지 않습니다. 브라우저 사진 초안 암호화와 실물 미검증 범위는 [카메라 기능](camera-capture.md)을 확인합니다.

## 2026-12-01 회신 주소 미기재 시 AI 분석 생략 및 최우선 폐기 추천

- 고민 편지 이미지 OCR 완료 후 회신 주소가 미기재(`addressStatus === "missing"`)인 경우 `risk`·`replyNecessity` AI 분석 작업을 큐에 넣지 않고 생략(`processing.aiStatus = "skipped"`)하며, 최우선으로 폐기 추천(`analysis.kind = "unnecessary"`, `analysis.necessity = "unnecessary"`)으로 분류합니다.
- 주소 미기재(`aiStatus: "skipped"`) 편지는 상세 화면에서 근거 문장·카테고리·수동 고위험 신호 입력 UI를 숨기고 직원이 원본 확인 후 바로 분류/폐기 확정할 수 있도록 정리했습니다.
- 회신 주소가 기재된 편지에서는 `priority_review`(고위험 의심) → `possibly_not_needed`(답장 불필요, `risk=undetermined` 포함) → `normal`(일반 편지) → `undetermined`(판단 유보 · 직원 확인 필요) 순으로 매핑합니다.

## 2026-12-02 케이스별 근거 분리 · 문장별 이유 · 일반 편지 AI 요약 저장

- `MvpWorker.project()`에서 `analysis.evidence`와 `analysis.evidenceReasons`를 최종 분류(`kind`)에 맞는 분석기 결과만으로 분리합니다(`risk`는 고위험 근거만, `unnecessary`는 답장 불필요 근거만, `undetermined`는 빈 배열).
- 일반 편지(`normal`)는 `replyNecessity.summary`와 `risk.summary`를 결합한 AI 직접 설명을 `analysis.summary`에 저장해 상세 화면의 분류 근거 요약으로 표시합니다.

## 2026-12-02 `MVP_VERSION_CONFLICT` 충돌 도배 방지 및 로컬 개발 워커 기본 비활성화

- `MvpService.transaction()`에서 쓰기(`u.writes`)가 0건이면 `service_commit` 호출을 생략해 불필요한 버전 충돌(`40001`)을 방지합니다.
- `MvpWorker.tick()`에서 이미 `running` 중인 비-OCR 분석 작업이 있으면 다른 `queued` 분석 작업 선점을 건너뛰고, 충돌(`ConflictException`) 시 2초 즉시 재시도 대신 지터가 포함된 지수 백오프(`backoffMs`)로 전환합니다.
- `MvpService.snapshot()`의 만료 편지 자동 반환(`expireStaleClaims`)을 in-flight 단일 실행으로 합치고 동시 충돌을 안전하게 재조회 처리합니다.
- `npm run dev` / `npm run dev:mvp`는 배포 서버 워커와의 중복 경쟁을 막기 위해 기본적으로 `WORKER_ENABLED=false`로 실행합니다(DB 읽기·쓰기·업로드는 그대로 동작). 로컬 워커 실행이 필요할 때는 `npm run dev:mvp:worker`를 사용합니다.

## 2026-12-07 고위험 검토 긴급도(`riskTier`) 및 9대 체크리스트 전달

- `MvpWorker.project()`와 공통 계약(`@ongi/contracts`)·상세 화면(`LetterReviewDetail.tsx`)에 선택 필드 `riskTier`(`immediate_crisis` / `mental_health_review` / `none`)와 `riskChecklist`(9대 평가 항목·보호 요인)를 연결해 직원이 즉시 위기와 정신건강·전문상담 검토 대상을 구분할 수 있게 했습니다.
