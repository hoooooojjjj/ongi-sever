# 2026-11-30 편지 AI 신뢰도 평균 계산 및 99% 상한 표시

## 변경 요약

- `apps/api/src/modules/dashboard/mvp/worker.ts`: 고민 편지의 `analysis.confidence`를 고위험 분석(`risk`)과 답장 필요성 분석(`replyNecessity`) 신뢰도의 반올림 평균값으로 계산하고 최대 `99`로 상한을 적용했습니다.
- `apps/dashboard/src/features/incoming-letters/undeterminedReason.ts`·`LetterReviewDetail.tsx`: 기존에 저장된 편지에도 즉시 반영되도록 `latestMvp.runs`의 두 분석 신뢰도 평균(없으면 `analysis.confidence`)을 반올림해 최대 `99%`로 표시하도록 변경했습니다(`100`이 나와 `미제공`으로 표시되던 문제 해결).
- `apps/dashboard/test/undetermined-reason.test.ts`에 평균·상한 테스트를 추가했습니다.

## 검증 방법

- 대시보드·도구 단위 테스트, 타입체크, 빌드, 문서 동기화/커버리지, 포맷 검사 확인
- 실제 외부 Gemini 호출·원격 DB 적용은 실행하지 않았습니다.
