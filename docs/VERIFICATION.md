# 검증 기록

실행일: 2026-10-31 (Asia/Seoul). 대상: `/Users/ryuhojun/Documents/ongi-sever`. Node 23.6.0, npm 10.9.2, macOS arm64.

## 통과

- `npm ci`: 잠금 파일로 재설치 성공.
- `npm run build`: TypeScript 빌드 성공.
- `npm run openapi`: 저장된 OpenAPI 생성 성공.
- `npm test`: **11개 통과, 실패/스킵 0개**.
- `npm audit --omit=dev`: 알려진 취약점 0건. 설치 시 전체 의존성 감사도 0건.
- 컴파일된 `dist/main.js`를 별도 프로세스로 실행: `/health/live` 200, 인증 없는 OCR 조회 401, stdout/stderr에서 합성 비밀키 미노출.

## 테스트 범위

| 범위         | 검증                                                                                                  |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| HTTP·작업    | 인증 누락, 주체별 격리, PNG/JPEG 디코딩, 손상/미지원/장수/용량 제한, 명시적 페이지 순서               |
| 멱등성       | 동일 요청의 작업 ID 재사용, 문서 옵션·페이지 순서 변경 충돌                                           |
| 이미지       | EXIF 방향 적용, 원본 보존, 처리 PNG 메타데이터 제거, 픽셀 제한·품질 경고                              |
| CLOVA 어댑터 | V2·ko·Base64·인증 헤더, 공통 결과·필드 좌표·줄바꿈·미검출 정규화                                      |
| 장애         | 인증/설정/일시 오류 코드 구분, 실제 timeout signal, 제한 재시도, 부분 실패                            |
| Worker       | HTTP와 분리된 자동 폴링, 완료 페이지 보존, 미검출과 처리 성공 분리, 민감 내부 오류의 안정적 코드 변환 |
| DB RPC       | 실제 SQL 마이그레이션 실행, 중복 claim 방지, 임대 갱신·만료·오래된 토큰 저장 차단                     |
| 재시작       | 디스크 DB 종료/재개, 시도 소진 복구, 마지막 페이지 저장 후 finish 직전 장애 복구                      |
| 삭제·권한    | 파일 삭제 실패 시 manifest 보존과 재시도, RLS·브라우저 RPC 권한 취소                                  |

## 미실시 및 한계

- 실제 호스팅 Supabase의 PostgREST RPC·Storage 업로드/삭제/버킷 정책: 계정 정보 없음.
- 서로 다른 PostgreSQL 세션의 SKIP LOCKED 동시 경쟁 및 여러 서버의 외부 호출 속도: 미실시. PGlite는 한 DB 세션에서 실제 PostgreSQL SQL을 실행합니다. 동시 Promise claim 결과 하나만 획득하는 것은 확인했으나 실제 다중 세션 잠금 경쟁 검증을 대체하지 않습니다.
- 실제 CLOVA 요청·비용·손글씨 정확도 평가: 키 없음. 공급자 테스트의 네트워크 응답은 모의입니다.
- Docker build/run: 이 실행 환경에 Docker 없음.
- Node 22 컨테이너 실행: 미실시. 실제 로컬 검증은 Node 23.6.0입니다.

운영 설정 이후 README의 업로드 curl로 두 페이지의 접수→조회→부분 실패를 확인하고, Worker 강제 종료 후 임대 만료 복구 및 Storage 정리를 확인해야 합니다. 인식 정확도는 EVALUATION.md 절차로 별도 측정하세요. 실제 편지·키는 저장소에 추가하지 않았으며 커밋/운영 배포는 수행하지 않았습니다.

## OCR 모듈 분리 검증

2026-10-31 후속 작업에서 공통 OCR을 `src/ocr`로 분리하고 `POST /v1/ocr/recognize`와 Supabase 없는 `dev:ocr` 실행 모드를 추가했습니다. 위 초기 검증 기록 이후의 결과입니다.

- 전체 테스트: 31개 통과. 기존 영속 작업·SQL·Worker, 결합 공급자, 평가 도구, 새 단독 API 포함.
- `npm run test:ocr`: 8개 통과. Supabase 서버 및 실제 공급자 네트워크 호출 없이 실행.
- TypeScript 빌드와 평가 도구 타입 검사 통과. 미사용 변수/매개변수 검사 활성화.
- OpenAPI 재생성, Prettier 검사, `git diff --check` 통과.
- 컴파일된 OCR 단독 앱을 루프백 임시 포트에서 실행해 기존 개발 사진 page-2를 HTTP로 1회 전송. 실제 CLOVA + Gemini 결합 응답 HTTP 200, 최종 전사 291자, `needs_review` 확인. 이 실행은 공급자별 1회 호출이며 재시도하지 않았습니다. 앱은 확인 후 종료했습니다.
- 실제 응답은 Git 제외 경로 `evaluation/private/runs/module-api-smoke-001/result.json`에 테스트 기록으로 보관했습니다. API 자체에는 이미지·결과 파일 저장 코드가 없습니다.

이 리팩터링은 DB 마이그레이션을 추가하지 않습니다. 전체 작업 서버의 기존 DB 설정 필요 여부와 별개로 단독 API는 DB/Storage를 사용하지 않습니다. Dockerfile은 새 빌드 진입점 복사를 반영했으며 실제 Docker 이미지 빌드는 수행하지 않았습니다. 1장 연결 확인은 정확도 평가나 사람 검수를 대체하지 않습니다.
