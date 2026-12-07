# 2026-12-07 온기 고위험군 판별 기준(v2) · 9대 체크리스트 · 저장형 등록 · RAG 56건 고도화

## 달라진 점

- **온기 고위험 판별 기준(`ongi-risk-v2`, R1~R7) 및 9대 체크리스트 구조화 출력**: `apps/api/src/modules/ai/analysis/ongi-risk-v2.ts`를 추가하고 `segment.analyzer.ts`·`risk.analyzer.ts`·`analysis.types.ts`에 `riskTier`(`immediate_crisis` / `mental_health_review` / `none`)와 PDF 2p 기반 9대 체크리스트(자살 사고·의도·계획·과거 이력·우울/절망·사회적 고립·정신건강 문제·보호 요인·타인 위해 위험)를 구조화 출력으로 도입했습니다. Tier 1(즉시 위기)과 Tier 2(정신건강·전문상담 검토) 모두 `priority_review`로 추천하되 직원이 긴급도를 구분할 수 있습니다.
- **저장형 분석 API(`AnalyzerRegistry`) 자동 등록**: `AiModule`에서 `RISK_MODE=temporary` 활성 시 `createRiskAnalyzer`를 `AnalyzerRegistry.risk`에 자동 연결해 `POST /v1/analysis/pre-reply` 및 `AnalysisWorker`에서도 `ongi-risk-v2` + `RiskRagService`가 동작하도록 구현했습니다. 기본 차단(`RISK_MODE=disabled`)과 `replyNecessity` 미등록 차단은 유지합니다. `AnalysisTestService`의 고정 신뢰도 `82`도 제거하고 실제 모델 확신도를 반환합니다.
- **RAG 지식 베이스 56건 확장 및 검색 개선**: `data/rag/risk-knowledge-seed.json`에 실제 원문·개인정보를 일절 포함하지 않은 추상화 카드 10건(위험 지표 5건 + 오탐 방지 반례 5건)을 추가해 총 56건(위험 36 + 반례 20)으로 확장했습니다. `RiskRagService`는 긴 편지 말미 2개 윈도우를 반드시 포함(`maxWindows=20`)하고, `mergeRagMatches`에서 위험 지표(`topK`)와 반례(`maxBoundary=2`)가 서로 밀려나지 않도록 균형 병합합니다.
- **대시보드 긴급도·체크리스트 연동**: `packages/contracts/src/mvp.d.ts`, `worker.ts`, `LetterReviewDetail.tsx`에 선택 필드 `riskTier`와 `riskChecklist` 표시를 추가했습니다.
- **로컬 비공개 벤치마크 하네스**: `scripts/risk-benchmark.ts`(`npm run risk:benchmark`)를 추가했습니다. 실제 편지 데이터는 `.gitignore` 처리된 `evaluation/private/risk-benchmark/`에서만 읽으며 콘솔·리포트에 원문을 출력하지 않습니다.

## 검증

- **자동화 테스트(합성 · 외부 호출 없음)**: `risk.test.ts`(R1~R7·9대 체크리스트·`riskTier`), `rag.test.ts`(56건 시드 스키마·말미 윈도우 보장·균형 병합), `analysis.test.ts`(저장형 `pre-reply` + `AnalysisWorker`에서 `ongi-risk-v2` 자동 실행) 및 `npm run finish` 전체 통과.
- **로컬 비공개 정량 벤치마크(실제 Gemini `gemini-3.5-flash-lite` + `gemini-embedding-001`, 중복 제거·PII 마스킹 87건)**:
  - **블라인드 Holdout(44건, 튜닝 미접촉):** v1 대비 Recall `83.3% → 91.7%`, Precision `90.9% → 91.7%`, F1 `87.0% → 91.7%`, Accuracy `93.2% → 95.5%`, Tier 2 Recall `60.0% → 100.0%`, FPR `3.1%` 유지.
  - **Dev(43건):** Recall `66.7% → 100.0%`, Precision `72.7% → 100.0%`, F1 `69.6% → 100.0%`.
  - **전체 87건 합산:** Recall `75.0% → 95.8%`, Precision `81.8% → 95.8%`, F1 `78.3% → 95.8%`, Accuracy `88.5% → 97.7%`, Tier 2 Recall `40.0% → 100.0%`, FPR `6.3% → 1.6%`.
- **미실시(별도 수동 작업)**: 원격 Supabase `risk_knowledge_chunks`에 새 56건 시드 업서트(`npm run rag:seed`) 및 원격 배포는 실행하지 않았습니다.
