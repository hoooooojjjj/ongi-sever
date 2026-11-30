# 2026-11-30 고위험 분석 불확실 구간 강제 유보 덮어쓰기 제거

## 변경 요약

- `apps/api/src/modules/ai/analysis/segment.analyzer.ts`에서 고위험 분석(`kind === "risk"`) 결과가 `no_signal_detected`일 때 `uncertain` 또는 `[판독불가]`가 존재한다는 이유만으로 `undetermined`로 강제 덮어쓰던 후처리 규칙을 제거했습니다.
- `apps/api/src/modules/ai/analysis/risk.analyzer.ts`의 프롬프트를 `risk-sentence-v3`로 갱신해, 불확실·판독 불가 구간이 핵심 문맥 파악을 막아 고위험 여부를 판단할 수 없을 때만 `undetermined`를 반환하도록 안내했습니다.
- 전체 페이지에 읽을 수 있는 텍스트가 전혀 없는 경우는 기존처럼 모델 호출 없이 `undetermined`를 유지합니다.
- `apps/api/test/risk.test.ts` 및 `docs/features/analysis.md`를 갱신했습니다.

## 검증 방법

- 타입체크, 빌드, 문서 동기화/커버리지, 포맷 검사, 단위 테스트(`risk.test.ts` 내 비-HTTP 단위 검증 포함) 확인
- 실제 외부 Gemini 호출·원격 DB 적용은 실행하지 않았습니다.
