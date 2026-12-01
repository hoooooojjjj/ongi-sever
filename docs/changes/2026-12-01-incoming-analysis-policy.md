# 2026-12-01 고민 편지 AI 분석 정책 개편 (주소 미기재 AI 생략 · T4 초엄격화)

## 달라진 점

- **주소 미기재 시 AI 분석 생략 및 최우선 폐기 추천**: 고민 편지 이미지 OCR 완료 시 회신 주소가 없으면(`addressStatus === "missing"`), 고위험군(`risk`)과 답장 필요성(`replyNecessity`) AI 호출을 생략(`aiStatus: "skipped"`)하고 즉시 폐기 추천(`unnecessary`)으로 분류합니다.
- **상세 화면 정리**: 주소 미기재로 AI 분석이 생략된 편지는 상세 화면에서 근거 문장·카테고리·수동 고위험 신호 입력 UI를 숨기고, 원본 사본 확인 후 바로 폐기/분류 확정할 수 있도록 개선했습니다.
- **답장 필요성 T4 초엄격화**: 단순 한두 줄 의례적 인사·형식적 감사만 `possibly_not_needed`로 제한하고, 짧은 감사라도 감정·근황·후속 소감이 있으면 `reply_needed`로 판단하도록 가이드라인을 강화했습니다.
- **판단 유보(`undetermined`) 유지**: 주소가 기재된 편지에서 `risk` 또는 `replyNecessity`가 `undetermined`이면 폐기 추천이 아니라 `AI 판단 유보 · 직원 확인 필요`로 유지합니다(단, `risk === undetermined`이면서 `replyNecessity === possibly_not_needed`이면 `답장 불필요 검토` 유지).

## 검증

- `npm run test:analysis`, `npm test`, `npm run docs:sync`, `npm run finish` (합성 테스트 기준, 실제 외부 Gemini/OCR 호출 미실시)
