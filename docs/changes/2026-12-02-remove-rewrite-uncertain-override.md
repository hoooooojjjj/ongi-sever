# 2026-12-02 답장 검수(`rewrite`) 불확실 구간 강제 유보 덮어쓰기 제거

## 달라진 점

- `apps/api/src/modules/ai/analysis/rewrite.analyzer.ts`에서 원 사연·답장에 OCR `uncertain`이나 부분 `[판독불가]`가 1곳이라도 있으면 `met`·`not_applicable` 판정을 무조건 `unknown`으로 덮어쓰던 서버 후처리 규칙을 제거했습니다.
- 프롬프트 버전을 `rewrite-sentence-v3`로 갱신해, 불확실 구간이 해당 기준의 핵심 문맥 파악을 막아 판단할 수 없을 때만 `unknown`을 반환하고 문맥이 충분하면 `met`(또는 W2 `not_applicable`)로 판정하도록 안내했습니다.
- 전체 본문 판독 불가 시 LLM 미호출 `undetermined` 반환과 불확실 구간 근거 인용 거부(`ANALYSIS_UNCERTAIN_EVIDENCE`)는 기존대로 유지합니다.

## 검증

- `npm run docs:sync`, `npm run typecheck`, `npm run build`, `npm test` (`rewrite.test.ts` 포함 전체 테스트 통과), `npm run docs:check`, `npm run docs:coverage`, `npm run format:check` (실제 외부 Gemini 호출 미실시)
