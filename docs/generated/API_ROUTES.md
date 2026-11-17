<!-- 자동 생성: 직접 편집하지 말고 npm run docs:sync 실행 -->

# API 경로

실제 계약은 [OpenAPI](../openapi.json)가 기준입니다. 직원 인증용 API는 아직 없습니다.

| 메서드 | 경로                                 | 용도                                                                             | 인증           |
| ------ | ------------------------------------ | -------------------------------------------------------------------------------- | -------------- |
| GET    | /health/live                         | 프로세스 상태 확인                                                               | 공개 상태 확인 |
| GET    | /health/ready                        | DB·Private 버킷·분석 테이블 준비 상태 확인                                       | 공개 상태 확인 |
| GET    | /health/release                      | 배포 커밋 식별자                                                                 | 공개 상태 확인 |
| GET    | /v1/analysis/jobs/{analysisJobId}    | 분석별 진행 상태와 결과 조회                                                     | 서버 API 키    |
| POST   | /v1/analysis/post-reply              | 답장 후 재작성 검수 접수                                                         | 서버 API 키    |
| POST   | /v1/analysis/pre-reply               | 답장 전 분석 접수                                                                | 서버 API 키    |
| POST   | /v1/analysis/reply-necessity/test    | 임시 가이드로 답장 필요성 테스트 (저장 없음)                                     | 서버 API 키    |
| POST   | /v1/analysis/rewrite/test            | 원 사연·답장 재작성 검수 (임시 기준·저장 없음)                                   | 서버 API 키    |
| POST   | /v1/analysis/risk/test               | 임시 가이드로 고위험 검토 테스트 (저장 없음)                                     | 서버 API 키    |
| POST   | /v1/dashboard/mvp/assets             | 원 사연·답장용 사진 한 장 등록. 여러 장은 순서대로 등록 후 하나의 content로 제출 | 공개 상태 확인 |
| POST   | /v1/dashboard/mvp/commands/{command} | 검증된 업무 명령 실행                                                            | 공개 상태 확인 |
| GET    | /v1/dashboard/mvp/config             | 공유 테스트 공간 설정·시연용 참여자                                              | 공개 상태 확인 |
| GET    | /v1/dashboard/mvp/letters            | 원 사연 목록 (상태·검색·페이지 조회)                                             | 공개 상태 확인 |
| GET    | /v1/dashboard/mvp/replies            | 답장 목록 (상태·검색·페이지 조회)                                                | 공개 상태 확인 |
| GET    | /v1/dashboard/mvp/runs/{runId}       | 분석 결과와 변경하지 않는 실행 시도 이력 조회                                    | 공개 상태 확인 |
| GET    | /v1/dashboard/mvp/snapshot           | 역할 화면용 공유 업무 상태·문서·개별 처리 결과 조회                              | 공개 상태 확인 |
| GET    | /v1/dashboard/status                 | 대시보드 연결 확인                                                               | 공개 상태 확인 |
| POST   | /v1/ocr/jobs                         | 편지 OCR 작업 생성                                                               | 서버 API 키    |
| GET    | /v1/ocr/jobs/{jobId}                 | OCR 진행 상태 조회                                                               | 서버 API 키    |
| GET    | /v1/ocr/jobs/{jobId}/result          | 페이지별 OCR 결과 조회                                                           | 서버 API 키    |
| POST   | /v1/ocr/recognize                    | 사진 한 장에서 텍스트 추출                                                       | 서버 API 키    |
