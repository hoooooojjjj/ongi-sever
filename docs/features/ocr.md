<!-- feature: {"id":"ocr","title":"OCR·영속 작업","owner":"AI","status":"구현됨","paths":["apps/api/src/modules/ai/ocr/","apps/api/src/modules/ai/jobs/","apps/api/src/modules/ai/supabase.ts","apps/api/src/ocr-main.ts","scripts/evaluation/","scripts/fixtures.ts","scripts/cleanup.ts"]} -->

# OCR·영속 작업

## 목적

사진에서 편지 내용을 추출하고 버전이 있는 결과를 보관합니다.

## 현재 가능한 것

단일 OCR, 여러 페이지 영속 작업, CLOVA+이미지 기반 Gemini 보정, 재시도·보관 정리와 평가 도구가 있습니다.

## 아직 안 되는 것

직원 업무 엔티티·로그인·전사문 직원 수정 화면·좌표 재정렬은 없습니다. 정확도 수치는 정답 검수 전 확정하지 않습니다.

## 관련 코드·API

- `apps/api/src/modules/ai/ocr/`
- `apps/api/src/modules/ai/jobs/`
- `apps/api/src/modules/ai/supabase.ts`
- `apps/api/src/ocr-main.ts`
- `scripts/evaluation/`
- `scripts/fixtures.ts`
- `scripts/cleanup.ts`
- 기존 `/v1/ocr/recognize`, `/v1/ocr/jobs`, 작업/결과 조회. 자세한 계약은 [OCR 안내](../OCR_MODULE.md).

## 검증 방법

npm run test:ocr 및 전체 HTTP·SQL·Worker·평가 테스트. 이번 구조 변경 검증은 합성 공급자이며 실제 OCR 재호출이 아닙니다.

## 다음 작업

업무 엔티티와 OCR 결과 버전을 연결하고 직원 확인·수정 이력을 설계합니다.

## 분리 배포 준비

Vercel·Railway·Supabase 공유 환경용 설정과 문서·검사 코드를 추가했습니다. 실제 배포는 아직 하지 않았습니다. [최초 설정](../DEPLOYMENT_TOMORROW.md)과 [수정·복구](../DEPLOYMENT.md)를 참고하세요. 기존 로컬/Mock 실행도 유지합니다.

# OCR 오류 표시

공유 MVP의 텍스트 접수는 OCR을 생략하므로 답장 필요성 분석의 동일 호출에서 주제 키워드를 최대 5개 추출한다. 기존 OCR/직원 라벨은 덮어쓰지 않는다. 과거 라벨 없는 완료 편지는 직원 수정이 필요하며 자동 유료 재분석하지 않는다.

상세 화면은 OCR 실행 오류와 판독 불가를 구분하고 실패 시 처리 상태와 수동 재시도를 제공한다. 페이지 OCR 작업이 실패한 경우 안전한 오류 코드를 업무 작업에 전달한다. 이미 저장된 과거 실패 기록은 자동으로 재분석하지 않는다.

## 2026-11-26 OCR 워커·정리 주기 폴링 최적화

- `OcrWorker`에 유휴 백오프(`POLL_MS` → 최대 30초)와 `JobsService.create()` 완료 시 즉시 깨우기(`wake`)를 적용해 유휴 DB 폴링 부하를 줄였습니다.
- `Maintenance`의 만료 임시 OCR 정리 주기를 60초에서 5분(300초)으로 완화했습니다.

## 2026-11-30 Gemini OCR 회신 주소·우편번호 추출

- 2차 Gemini OCR(`faithful-handwriting-contact-v4`)이 원본 이미지와 CLOVA 초안을 함께 확인해 `senderAddress`(주소 본문)와 `senderPostalCode`(우편번호 숫자)를 추출하고 정규화합니다.
- 온기 표준 편지지 하단의 `편지 답장 받으실 주소:` / `(우편번호)` 배치는 참고 힌트로 전달하며, 자유 편지지에 적힌 경우에도 문맥상 회신 주소·우편번호를 추출합니다.
- 추출된 주소·우편번호는 전사문(`text`) 맨 뒤에도 중복 없이 유지되며, `/v1/ocr/recognize` 및 `/v1/ocr/jobs/:jobId/result` 응답에 선택 필드로 포함됩니다.
- `faithful-handwriting-contact-v5`에서는 `keywords`를 11개 표준 카테고리 Enum(`학업 및 학교생활`, `진로 및 취업`, `직장 및 사회생활`, `건강`, `가족`, `연애 및 이별`, `친구 및 대인관계`, `감정 및 마음건강`, `경제 및 생활`, `상실·애도`, `기타`) 중 1~3개(미해당 시 `기타`)로 제한·정규화합니다.
