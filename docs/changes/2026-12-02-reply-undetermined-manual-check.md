# 2026-12-02 답장 검수 `해당 없음` 표시 및 판단 보류 직접 확인 전환

## 달라진 점

- `ReplyReviewDetail.tsx`에서 W2 항목이 `not_applicable`일 때 `확인 필요`가 아닌 `해당 없음`으로 표시합니다.
- AI 검수가 `판단 보류(undetermined)`로 완료된 답장에서도 `가이드라인 직접 확인` 체크박스를 활성화해 직원이 4개 항목을 직접 평가·확정할 수 있도록 개선했습니다(기존 AI 항목 설명도 함께 표시).
- `EvidenceText.tsx`와 `styles.css`에서 OCR이 남긴 `[판독불가]` 토큰을 빨간 점선 강조 스타일(`.evidence-unreadable`)로 시각화해 고민 편지와 답장 텍스트 뷰어 모두에서 판독 불가 구간을 한눈에 확인할 수 있게 했습니다.

## 검증

- `npm run docs:sync`, `npm run typecheck`, `npm run build`, `npm test`, `npm run docs:check`, `npm run docs:coverage`, `npm run format:check`
