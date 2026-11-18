# AI 분석 고위험 및 재작성 검토 신뢰도 추출 및 상세 화면 표시

## 달라지는 점

- AI 분석 엔진의 고위험도 판별(`risk`)과 답장 재작성 요청 판단(`rewrite`) 시 모델로부터 확신도/신뢰도(`confidence`, 0~100 정수)를 함께 추출하도록 프롬프트 지시 및 응답 스키마를 업데이트했습니다.
- 고민 편지 상세 페이지(`LetterReviewDetail.tsx`)에서 고위험 의심 편지인 경우 Figma W-04(#932:215) 스펙에 맞추어 신뢰도 텍스트(예: "신뢰도 82%")와 220px 프로그레스바를 제공합니다.
- 답장 상세 페이지(`ReplyReviewDetail.tsx`)에서 재작성 검토 답장인 경우 Figma W-09(#934:601) 스펙에 맞추어 40px 볼드 신뢰도 수치(예: "88%")와 '재작성 검토' 칩을 나란히 표시합니다. 신뢰도가 없는 경우(예: 통과 추천 등)에는 "신뢰도 미제공" 문구를 숨기고 추천 뱃지(예: '통과 추천')를 18px 굵은 글씨의 강조 뱃지로 확대 표시하도록 개선했습니다.
- MVP Worker(`worker.ts`)에서 rewrite 분석 결과의 `confidence`를 reply 엔티티에 정상 매핑하도록 보완했습니다.
- 합성 Mock 데이터(`fixtures.ts`, `processing.ts`) 및 마이그레이션 로직을 정비하여 피그마 기준 신뢰도 값(고위험 82%, 재작성 88%)이 시연 환경에서도 정상 렌더링되도록 연결했습니다.

## 변경 이유·영향 영역

- 변경 이유: API 분석 기능에서 고위험도 판별과 재작성 검토 판단 시 신뢰도를 추출하지 않고 null로 처리하고 있어 상세 페이지에서 신뢰도가 노출되지 않거나 "신뢰도 미제공"으로 표시되던 문제를 해결하고, Figma 발표 명세(#932:215, #934:601)와 일치시키기 위함입니다.
- 영향 영역:
  - 서버: `apps/api/src/modules/ai/analysis/risk.analyzer.ts`, `apps/api/src/modules/ai/analysis/segment.analyzer.ts`, `apps/api/src/modules/ai/analysis/rewrite.analyzer.ts`, `apps/api/src/modules/dashboard/mvp/worker.ts`
  - 대시보드: `apps/dashboard/src/app/styles.css`, `apps/dashboard/src/features/prototype/fixtures.ts`, `apps/dashboard/src/features/prototype/processing.ts`, `apps/dashboard/src/features/prototype/migrations.ts`
  - 기능 문서: `docs/features/incoming-letters.md`, `docs/features/reply-review.md`, `docs/features/analysis.md`

## 검증

- 단위 및 통합 테스트:
  - `node --import tsx --test apps/api/test/risk.test.ts apps/api/test/rewrite.test.ts`: 모델이 confidence를 제공할 때 정상 추출되는 테스트 및 null fallback 호환성 검증 통과 (11개 테스트 통과).
  - `npm test`: 전체 179개 테스트 정상 통과.
- 프로젝트 전체 정밀 검증:
  - `npm run finish` (문서 동기화, 아키텍처 경계 검사, 타입 검사, 빌드, 전체 테스트, 문서 커버리지, 포맷 검사) 100% 통과 확인.
- 미실시 검증:
  - 실제 Gemini API 호출 및 실시간 원격 DB 적용은 로컬 모의/합성 환경에서 진행되었으며, 실제 유료 외부 호출은 수행하지 않았습니다.

## 미완료·후속 작업

- 실제 공식 운영 가이드라인 확정 시 캘리브레이션된 확률 모델 적용.
- 원격 배포 환경에서의 실제 Gemini API 응답 신뢰도 정밀 모니터링.
