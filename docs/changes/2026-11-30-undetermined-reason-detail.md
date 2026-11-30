# 2026-11-30 AI 판단 유보 사유 상세 표시

## 변경 요약

- `apps/dashboard/src/features/incoming-letters/undeterminedReason.ts`를 추가하고 `LetterReviewDetail.tsx`에 연결해, 편지 분석 결과가 `undetermined`(`AI 판단 유보 · 직원 확인 필요`)일 때 고위험 신호 분석·답장 필요성 분석 각각의 판정 상태와 AI가 반환한 실제 사유(`summary`)를 표시하도록 개선했습니다.
- OCR 전사에 `UNCERTAIN_TRANSCRIPTION` 경고나 `[판독불가]` 구간이 포함된 경우, 원본 이미지를 함께 확인하도록 안내 문구를 추가했습니다.
- `apps/dashboard/test/undetermined-reason.test.ts` 단위 테스트를 추가했습니다.

## 검증 방법

- 대시보드·도구 단위 테스트, 타입체크, 빌드, 문서 동기화/커버리지, 포맷 검사 확인
- 실제 외부 OCR/AI 호출·원격 DB 적용은 실행하지 않았습니다.
