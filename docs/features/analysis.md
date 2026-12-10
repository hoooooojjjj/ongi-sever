<!-- feature: {"id":"analysis","title":"편지 분석 접수·조회","owner":"AI","status":"구현됨","paths":["apps/api/src/modules/ai/analysis/","apps/api/src/modules/ai/rag/","scripts/rag-seed.ts","scripts/rag-eval.ts","scripts/risk-benchmark.ts","scripts/necessity-smoke.ts","scripts/risk-smoke.ts","scripts/rewrite-smoke.ts"]} -->

# 편지 분석 접수·조회

## 목적

답장 전 위험/답장 필요성, 답장 후 재작성 검수를 독립 작업으로 관리합니다.

## 현재 가능한 것

위험·답장 필요성·재작성 분석의 근거 후보는 문장 단위이며, 긴 문장만 400자로 나눈다. 모델이 선택한 근거만 정확한 원문 위치로 복원하고 불확실 구간을 거부한다. 재작성의 대표 근거는 미충족 항목, 판단 유보는 unknown 항목으로 제한하되 항목별 근거는 유지한다.

공유 MVP 스냅샷 분석은 답장 필요성의 기존 호출에 주제 키워드 추출을 포함한다. 키워드 요청만 별도 프롬프트 버전으로 기록하고 분류 기준과 confidence=null 정책은 유지한다. 단독 분석 API에는 이 옵션을 적용하지 않는다.

별도 임시 답장 필요성 테스트 API가 있습니다. 직접 텍스트 또는 저장된 OCR을 읽어 Gemini로 판단하고 결과는 저장하지 않습니다. REPLY_NECESSITY_MODE=temporary로 명시적으로 켭니다. 가이드는 임시이며 운영 기준이 아닙니다.

접수·조회·입력 버전 검증·독립 결과·재시도 기반이 있습니다. 기존 OCR 참조형 저장 분석기는 미등록이므로 GUIDELINE_NOT_CONFIGURED/blocked를 반환합니다.

## 아직 안 되는 것

공식 운영 가이드와 저장형 운영 분석기는 아직 미등록입니다. 임시 필요성·고위험 테스트만 별도 활성화할 수 있으며 정상·폐기·통과·검증된 신뢰도를 확정하지 않습니다. 임시 텍스트 재작성 검수는 REWRITE_MODE=temporary로 켜며 공식 운영 검수와 구분합니다.

## 관련 코드·API

- `apps/api/src/modules/ai/analysis/`
- 기존 `/v1/analysis/pre-reply`, `/v1/analysis/post-reply`, 작업 조회. [분석 API](../ANALYSIS_API.md).

## 검증 방법

npm run test:analysis. blocked/null 결과, 소유권·버전·부분 실패·재시도를 합성 데이터로 검증합니다.

## 다음 작업

승인된 가이드라인·버전·판정 기준을 받은 뒤 실제 분석기를 별도 구현·평가합니다.

근거 연결 v2: 모델은 서버가 번호를 붙인 원문 구간 ID를 선택합니다. 서버가 해당 구간의 원문과 코드 포인트 위치를 반환하므로 줄바꿈·띄어쓰기 재작성이나 반복 문장의 위치 모호함을 피합니다. 존재하지 않는 구간·판독 불가·불확실 구간과 잘못된 조항은 계속 거부합니다.

고위험 테스트: RISK_MODE=temporary로 별도 활성화하며 /v1/analysis/risk/test에서 원문 근거와 검토 추천, 모델의 판단 신뢰도(confidence 0~100)를 반환합니다. 분석 결과는 저장하지 않으며 의료 진단·안전 보장·자동 대응이 아닙니다. 세 테스트 API의 동시 처리 한도는 합계 1개입니다.

재작성 테스트는 originalText와 replyText만 받아 네 항목과 추천, 전체 판단 신뢰도(confidence 0~100)를 반환합니다. DB 관계 조회·연결 검증·저장을 하지 않으며 상위 서비스가 연결한 쌍을 전달한다고 전제합니다.

## 2026-11-18 공유 MVP 연결

명시적 MVP 모드의 실제 서버 연결을 추가했습니다. 기존 Mock/AI 테스트 계약과 구분하며 [업무 서버 기능](mvp-backend.md)과 [설정·보관·제한](../MVP_BACKEND.md)을 참고하세요. 원격 DB 적용과 외부 호출은 별도 검증입니다.

## 2026-11-26 분석 워커 유휴 백오프 적용

- `AnalysisWorker`에 유휴 백오프(`POLL_MS` → 최대 30초)와 `AnalysisService.create()` 시 즉시 깨우기(`wake`)를 적용해 유휴 DB 폴링 호출을 줄였습니다.

## 2026-11-30 고위험 분석 불확실 구간 강제 유보 덮어쓰기 제거

- `segment.analyzer.ts`에서 `no_signal_detected` 결과를 `uncertain`/`[판독불가]` 존재만으로 무조건 `undetermined`로 덮어쓰던 후처리 규칙을 제거했습니다. OCR의 `uncertain`·`[판독불가]` 정보는 이미 모델에 함께 전달되므로, `risk-sentence-v3` 프롬프트 기준으로 문맥 파악이 실제로 막혀 판단할 수 없을 때만 Gemini가 `undetermined`를 반환합니다. 전체 텍스트가 판독 불가인 경우는 기존처럼 모델 호출 없이 `undetermined`를 반환합니다.
- 답장 필요성 분석의 키워드 추출(`necessity-sentence-category-v5`)도 11개 표준 카테고리 Enum(1~3개, 미해당 시 `기타`)으로 통일했습니다.

## 2026-12-01 답장 필요성 T4 기준 초엄격화

- `temporary-reply-necessity-v1`의 T4 조항을 실질적 고민·감정·근황·소감 없는 단순 한두 줄 의례적 인사/형식적 감사로 한정하고, 짧은 감사라도 감정·근황·후속 소감이 담겨 있으면 `reply_needed`로 분류하도록 기준을 강화했습니다.

## 2026-12-02 근거 문장별 이유(`reason`) 추출 추가

- `segment.analyzer.ts`의 Gemini 출력 JSON 스키마와 `analysis-evidence.ts` 복원 결과에 문장별 짧은 한 줄 이유(`evidence[].reason`)를 추가해, 고위험군(`risk`)과 답장 필요성(`replyNecessity`) 각 근거 문장이 왜 해당 조항에 해당하는지 함께 반환합니다.

## 2026-12-02 답장 검수(`rewrite`) 불확실 구간 강제 유보 덮어쓰기 제거

- `rewrite.analyzer.ts`에서 `uncertain` 또는 부분 `[판독불가]`가 존재한다는 이유만으로 `met`·`not_applicable` 판정을 무조건 `unknown`으로 덮어쓰던 서버 후처리 규칙을 제거하고, `rewrite-sentence-v3` 프롬프트에서 핵심 문맥 파악이 실제로 막힐 때만 `unknown`을 반환하도록 위임했습니다. 전체 판독 불가 시 모델 미호출 `undetermined`와 불확실 구간 근거 거부(`ANALYSIS_UNCERTAIN_EVIDENCE`)는 유지합니다.

## 2026-12-03 고위험군 분석 Supabase `pgvector` 기반 RAG 구축

- `supabase/migrations/202612030001_risk_rag_pgvector.sql`에 3계층(`official_guideline`, `academic_case`, 향후 `staff_confirmed_case`)을 지원하는 `risk_knowledge_chunks` 테이블(768차원 HNSW 인덱스, `service_role` 전용 RLS)과 코사인 유사도 검색 RPC `match_risk_knowledge_chunks`를 추가했습니다.
- `data/rag/risk-knowledge-seed.json`(위험 신호 31건 + 오탐 경계 반례 15건, 총 46건)과 멱등 적재 스크립트(`npm run rag:seed`), 24개 합성 경계 사례 임계치 평가 스크립트(`npm run rag:eval`)를 구성했습니다.
- `RiskRagService`는 `RISK_RAG_ENABLED=true`일 때 편지 문장을 2문장 슬라이딩 윈도우로 `gemini-embedding-001` 배치 임베딩한 뒤 임계치(`RISK_RAG_THRESHOLD`, 기본 `0.60`) 이상 상위 `RISK_RAG_TOP_K`(기본 `4`)건을 고위험 분석(`risk-sentence-rag-v4`)에 **참고 전용**으로 주입하며, 오류·타임아웃 시 기존 단독 분석으로 자동 Fallback합니다.
- 상세 화면(`LetterReviewDetail.tsx`)에서는 고위험 의심(`risk`) 근거 문장(`근거 N`)마다 AI가 직접 1:1 연결한 `risk_indicator` 참고 기준(`referenceId`)만 바로 아래에 펼침형으로 표시하고, `boundary_non_risk` 반례 카드는 프롬프트 오탐 방지용으로만 사용하며 UI에는 숨깁니다.

## 2026-12-07 온기 고위험군 판별 기준(`ongi-risk-v2`) · 9대 체크리스트 · 저장형 등록 · RAG 56건 고도화

- 온기 고위험군 판별 기준(우선 분류 6개 신호 · 7대 판별 항목 · 9대 평가 체크리스트)을 반영한 `ongi-risk-v2`(R1~R7)를 도입했습니다. Tier 1(즉시 위기: `immediate_crisis`)과 Tier 2(정신건강·전문상담 검토: `mental_health_review`) 모두 `priority_review`로 추천하되, 구조화 출력에 `riskTier`와 9대 체크리스트(보호 요인 포함)를 함께 기록해 직원이 긴급도를 구분할 수 있습니다.
- `AiModule`에서 `RISK_MODE=temporary` 활성 시 저장형 분석 API(`POST /v1/analysis/pre-reply`, `AnalyzerRegistry`)에도 `createRiskAnalyzer`를 자동 등록합니다. `RISK_MODE=disabled` 기본 차단과 `replyNecessity`/`rewrite` 미등록 차단 상태는 유지합니다.
- `AnalysisTestService`(`/v1/analysis/risk/test`)에서도 `RiskRagService`를 연결하고 고정값 `82` 대신 모델 확신도(`confidence`)를 그대로 반환합니다.
- `data/rag/risk-knowledge-seed.json`을 46건에서 56건(위험 지표 36건 + 오탐 방지 반례 20건, 실제 편지 원문·개인정보 미포함 추상화 카드)으로 확장하고, `RiskRagService`에 긴 편지 말미 2개 윈도우 보장(`maxWindows=20`)과 위험·반례 균형 Top-K 병합을 적용했습니다.
- 로컬 비공개 평가 하네스(`npm run risk:benchmark`, `.gitignore` 처리된 `evaluation/private/risk-benchmark/` 전용)로 중복 제거·PII 마스킹된 87건(Dev 43 / 블라인드 Holdout 44)을 평가한 결과, 기존 `v1` 대비 Holdout F1이 `87.0% → 91.7%`(Recall `83.3% → 91.7%`, Tier 2 Recall `60.0% → 100.0%`, Accuracy `93.2% → 95.5%`, FPR `3.1%` 유지), 전체 87건 F1이 `78.3% → 95.8%`(Recall `75.0% → 95.8%`, Precision `81.8% → 95.8%`, FPR `6.3% → 1.6%`)로 개선되었습니다. 원격 Supabase 시드 재적재(`npm run rag:seed`)는 별도 수동 적용 대상입니다.

## 2026-12-10 공개 저장소 RAG 시드 데이터 제외

- 파트너 기관 기준·사례가 공개 Git 저장소에 노출되지 않도록 `data/rag/`를 `.gitignore`에 등록해 공개 저장소에서 완전히 제외했습니다.
- `apps/api/test/rag.test.ts`는 코드 내부의 인라인 합성 데이터로 스키마·해시·임베딩 텍스트 생성을 검증하며, 실제 적재(`npm run rag:seed`) 시에는 `riskKnowledgeSeedListSchema` 형식의 비공개 로컬 시드 파일 경로를 인자로 전달합니다.
