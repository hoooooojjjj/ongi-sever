# 2026-12-03 고위험군 분석 Supabase pgvector 기반 RAG 시스템 구축

## 달라진 점

- **Supabase `pgvector` 지식 베이스**: `202612030001_risk_rag_pgvector.sql` 마이그레이션에 `risk_knowledge_chunks`(768차원 HNSW 인덱스, `official_guideline`·`academic_case`·추후 `staff_confirmed_case` 3계층)와 `match_risk_knowledge_chunks` 코사인 유사도 검색 RPC를 추가했습니다.
- **시드 데이터 & 적재/평가 스크립트**: 공신력 기관 가이드라인·학술 연구 기반 46개 지식 카드(위험 신호 31건 + 오탐 주의 반례 15건)를 `data/rag/risk-knowledge-seed.json`으로 병합하고, `npm run rag:seed`(해시 비교 기반 멱등 업서트)와 `npm run rag:eval`(24개 합성 경계 사례 임계치 분포 확인)을 추가했습니다.
- **참고 전용 RAG 검색 & 장애 격리**: `RiskRagService`가 `RISK_RAG_ENABLED=true`일 때 문장 슬라이딩 윈도우 배치 임베딩(`gemini-embedding-001`)으로 임계치(`0.60`) 이상 최대 4건을 검색해 `risk.analyzer.ts`(`risk-sentence-rag-v4`)에 보조 참고 기준으로 주입합니다. 임베딩·DB 오류 시 고위험 단독 분석으로 자동 Fallback합니다.
- **상세 화면 UI**: 고위험 의심(`risk`) 근거 문장(`근거 N`) 바로 아래에 AI가 직접 1:1 연결한 `risk_indicator` 참고 기준(`referenceId`)을 펼침형으로 표시하고, `boundary_non_risk` 반례 카드는 프롬프트 오탐 방지용으로만 쓰고 화면에서는 숨깁니다.

## 검증

- `rag.test.ts`에서 시드 46건 스키마 검증, 실제 PGlite `pgvector` SQL 마이그레이션·RLS·코사인 유사도 RPC 검증, 슬라이딩 윈도우·임계치·Fail-Safe 검증, `judgeRisk` 참고 블록 주입 검증 통과.
- 실제 Supabase Pro + `gemini-embedding-001` 기반 `npm run rag:seed`(46건 적재) 및 `npm run rag:eval`(24개 합성 경계 사례) 실행 결과, `threshold=0.60`에서 위험 12/12 재현(100%), 비위험 경계 가드 12/12(100%), 무방비 오탐 0/12(0%) 확인 후 기본값을 `0.60`으로 확정.
- `npm run docs:sync`, `npm run deploy:config:check`, `npm run architecture:check`, `npm run typecheck`, `npm run build`, `npm test`, `npm run docs:check`, `npm run docs:coverage`, `npm run format:check` 전체 통과.
