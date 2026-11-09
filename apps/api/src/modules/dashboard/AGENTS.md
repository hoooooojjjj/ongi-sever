# 대시보드 업무 서버 작업

루트 AGENTS.md, docs/ARCHITECTURE.md와 관련 기능 문서를 읽는다.

- 편지·답장 관계, 직원 결정·감사 이력·권한은 이 영역의 책임이다. AI 작업 상태와 분리한다.
- 현재 status 외 경로는 dashboardAccess에서 차단한다. 실제 직원 인증·허용 계정·역할과 권한 검증을 구현하기 전 우회하지 않는다.
- AI 연결은 ../ai/index의 AiModule·AiGateway만 사용한다. 기존 등록을 공유하고 Worker를 중복 등록하지 않는다. 인증된 서버 측 identity에서 principal을 결정한다.
- ocr_·analysis_ 테이블을 직접 수정하지 않는다. 업무 테이블은 service_ 접두사, 중앙 migrations의 새 파일을 사용한다. 원격 적용은 별도 사용자 지시가 필요하다.
- DTO와 Swagger 응답을 갱신하고 문서·공유 타입을 생성한다. 새 요청 파싱에는 본문 크기·형식·권한 검증이 필요하다. 현재 전체 앱의 bodyParser는 false다.
- 핵심 권한·버전 충돌·편지/답장 연결을 검증하고 관련 기능 문서·변경 기록·npm run finish를 완료한다.
