# OCR·AI 분석 작업

루트 규칙과 docs/OCR_MODULE.md, docs/ANALYSIS_API.md, 관련 기능 문서를 읽는다.

- 기존 API·소유자·버전·idempotency·lease·재시도·보관 계약을 보존한다.
- 대시보드 업무 코드를 import하지 않는다. 연결 변경은 공개 index/Gateway에서 제공한다.
- 가이드 미등록 시 분석은 blocked로 둔다. 프롬프트·모델·판정 기준 변경과 유료 평가를 요청 범위 없이 추가하지 않는다.
- 기존 SQL은 수정하지 않고 새 마이그레이션으로 확장한다. 합성 테스트와 실제 외부 호출을 구분한다.
- 기능 문서·변경 기록·공유 계약을 갱신하고 npm run finish를 실행한다.
