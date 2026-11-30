# 2026-12-01 OCR·AI 분석 1회 자동 재시도 및 답장 상세 재시도 버튼 추가

## 변경 요약

- **MVP 워커 1회 자동 재시도** (`apps/api/src/modules/dashboard/mvp/worker.ts`, `domain.ts`):
  - OCR 출력/일시 오류(`GEMINI_INVALID_OUTPUT`, `GEMINI_TRUNCATED`, `GEMINI_RATE_OR_QUOTA`, `MVP_OCR_INCOMPLETE`, `PROVIDER_BAD_RESPONSE`, `PROVIDER_UNAVAILABLE`, `PROVIDER_RATE_LIMIT`)와 AI 분석 출력/근거/일시 오류(`ANALYSIS_INVALID_OUTPUT`, `ANALYSIS_INVALID_EVIDENCE`, `ANALYSIS_EVIDENCE_SEGMENT_UNKNOWN`, `ANALYSIS_BLOCKED_OR_TRUNCATED`, `ANALYSIS_PROVIDER_ERROR`, `ANALYSIS_RATE_OR_QUOTA`, `ANALYSIS_NETWORK`)에 대해 세대당 **최대 1회 자동 재시도**를 수행합니다.
  - 2번째에도 실패하거나 `ANALYSIS_TIMEOUT`·인증/가이드 미설정 오류인 경우는 기존처럼 `failed`/`blocked`로 남겨 직원이 수동 재시도할 수 있으며, 수동 `retry` 시 `autoRetries`가 초기화됩니다.
- **답장 검수 상세 재시도 UI** (`apps/dashboard/src/features/reply-review/ReplyReviewDetail.tsx`):
  - 답장의 OCR 또는 AI 재작성 검수가 `pending`·`processing`·`failed` 상태일 때 `PrototypeProcessingPanel`을 표시해 실패 시 바로 재시도 버튼을 누를 수 있도록 연결했습니다.
- `apps/api/test/mvp.test.ts`에 자동 1회 재시도 성공 및 2회 실패 종료 테스트를 추가했습니다.

## 검증 방법

- API·대시보드 단위 테스트, 타입체크, 빌드, 문서 동기화/커버리지, 포맷 검사 확인
- 실제 외부 OCR/AI 호출·원격 DB 적용은 실행하지 않았습니다.
