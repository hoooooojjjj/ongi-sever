<!-- 자동 생성: 직접 편집하지 말고 npm run docs:sync 실행 -->

# API 경로

실제 계약은 [OpenAPI](../openapi.json)가 기준입니다. 직원 인증용 API는 아직 없습니다.

| 메서드 | 경로                              | 용도                                           | 인증           |
| ------ | --------------------------------- | ---------------------------------------------- | -------------- |
| GET    | /health/live                      | 프로세스 상태 확인                             | 공개 상태 확인 |
| GET    | /health/ready                     | DB·Private 버킷·분석 테이블 준비 상태 확인     | 공개 상태 확인 |
| GET    | /v1/analysis/jobs/{analysisJobId} | 분석별 진행 상태와 결과 조회                   | 서버 API 키    |
| POST   | /v1/analysis/post-reply           | 답장 후 재작성 검수 접수                       | 서버 API 키    |
| POST   | /v1/analysis/pre-reply            | 답장 전 분석 접수                              | 서버 API 키    |
| POST   | /v1/analysis/reply-necessity/test | 임시 가이드로 답장 필요성 테스트 (저장 없음)   | 서버 API 키    |
| POST   | /v1/analysis/rewrite/test         | 원 사연·답장 재작성 검수 (임시 기준·저장 없음) | 서버 API 키    |
| POST   | /v1/analysis/risk/test            | 임시 가이드로 고위험 검토 테스트 (저장 없음)   | 서버 API 키    |
| GET    | /v1/dashboard/status              | 대시보드 연결 확인                             | 공개 상태 확인 |
| POST   | /v1/ocr/jobs                      | 편지 OCR 작업 생성                             | 서버 API 키    |
| GET    | /v1/ocr/jobs/{jobId}              | OCR 진행 상태 조회                             | 서버 API 키    |
| GET    | /v1/ocr/jobs/{jobId}/result       | 페이지별 OCR 결과 조회                         | 서버 API 키    |
| POST   | /v1/ocr/recognize                 | 사진 한 장에서 텍스트 추출                     | 서버 API 키    |
