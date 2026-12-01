# 2026-12-02 고민 편지 AI 근거 분리 · 문장별 이유 추출 · 일반 편지 AI 직접 요약

## 달라진 점

- **문장별 이유(`reason`) 추출 및 좌/우 동일 표시**: `risk`와 `replyNecessity` 분석기가 근거 문장마다 1줄 이유를 함께 추출하고, 상세 화면의 좌측 원문 하이라이트 아래(`#932:164`)와 우측 AI 패널(`#932:210`)에 동일한 이유를 표시합니다.
- **케이스별 근거 분리**: `risk`에는 고위험 근거만, 주소 기재 `unnecessary`에는 답장 불필요 근거만 저장·표시해 서로 섞이지 않도록 수정했습니다.
- **판단 유보 단순화**: `undetermined` 편지는 우측 `판단 유보 사유` 박스만 표시하고 좌측 원문 하이라이트 및 우측 근거 문장 목록을 숨깁니다.
- **일반 편지 AI 직접 요약**: `normal` 편지의 `분류 근거 (AI 결과 요약)` 박스에 하드코딩 문구 대신 AI가 직접 작성한 요약(`analysis.summary`)을 표시합니다.

## 검증

- `npm run docs:sync`, `npm run typecheck`, `npm run build`, `npm test`, `npm run docs:check`, `npm run docs:coverage`, `npm run format:check` (합성 편지 4가지 케이스 단위/통합 테스트 통과, 실제 외부 Gemini 호출 미실시)
