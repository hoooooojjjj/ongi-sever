# 온기 AI 서버 설정 안내

손편지 업무를 보조하는 NestJS·TypeScript·Supabase 서버입니다. 사진 OCR과 작업 조회, 임시 필요성·고위험·재작성 분석, 별도 공유 MVP의 편지/답장 업무 저장을 구현했습니다. 기본 Mock 개발과 실제 MVP를 구분합니다. 기존 OCR 참조형 저장 분석은 공식 분석기 미등록으로 blocked이며, 별도 임시 분석과 MVP 업무 분석은 설정을 켜면 실행됩니다. 직원 인증·실제 발송·RAG는 후속입니다. 로컬 실행은 이 문서, 실제 분리 배포는 [배포 가이드](DEPLOYMENT.md)를 참고하세요.

## 실행 환경과 검증 범위

Node.js 22 LTS(22.12 이상), npm을 사용합니다. 패키지는 `package-lock.json`에 고정했습니다. 초기 서버 개발 당시 Node 23.6.0/npm 10.9.2로 검사했습니다. 최신 검증 결과는 변경 기록을 참고하세요. Docker는 Node 22 이미지를 사용하지만 이 환경에 Docker가 없어 이미지 빌드는 미실시했습니다.

**외부 설정 없는 테스트:** PGlite 내장 PostgreSQL에서 실제 마이그레이션을 실행하고, 테스트 전용 Storage와 합성 공급자를 연결합니다. 운영 코드에 메모리 작업 저장소 모드는 없습니다. HTTP·Worker 통합 테스트와 디스크 재시작 테스트를 포함합니다. PGlite는 Supabase의 PostgREST/Storage/Auth나 여러 DB 세션의 실제 경쟁 조건까지 검증하지 않습니다.

```bash
npm ci
npm run build
npm test
npm run openapi
```

**영속 작업 서버(`npm run dev`)는 `OCR_PROVIDER=mock`이어도 Supabase가 필요합니다.** OCR만 시험하려면 DB 없이 실행하는 `npm run dev:ocr`와 [단독 OCR API 안내](OCR_MODULE.md)를 사용하세요. Mock은 OCR 공급자만 교체하며, 작업·이미지 영속성은 동일하게 유지합니다. 8장 개발 사진으로 Gemini 단독/결합을 비교했습니다. 사람 정답 검수 전이라 정확도 수치는 산출하지 않았습니다.

## 처음 실행하기: 호스팅 개발용 Supabase 권장

1. Supabase에서 개발 프로젝트를 준비합니다. 프로젝트 URL과 서버 전용 service_role 또는 secret 키를 확인합니다. 계정 생성·비용 승인은 사용자가 수행합니다.
2. SQL Editor에서 `supabase/migrations/202610310001_ocr.sql`, `supabase/migrations/202610310002_clova_gemini.sql` 그리고 `supabase/migrations/202611020001_analysis.sql` 순서로 각각 **한 번** 실행합니다. 기존 프로젝트는 아직 적용하지 않은 추가 마이그레이션만 실행합니다. OCR 테이블/RPC와 `ocr-private` 버킷을 만듭니다. 파일은 마이그레이션 이력용이며 반복 실행 스크립트가 아닙니다.
3. Storage 콘솔에서 버킷이 **Private**, 허용 MIME이 `image/jpeg,image/png`, 파일 크기 제한이 10 MiB인지 확인합니다. OCR 버킷에 anon/authenticated 공개 정책을 추가하지 마세요. 기존 프로젝트에서는 광범위한 `storage.objects` 정책이 OCR 버킷까지 허용하지 않는지 확인합니다. 전용 개발 프로젝트를 권장합니다.
4. 아래 명령으로 `.env`를 만들고 URL·서버 키·API 키를 편집합니다.

```bash
# 아래 환경변수 예시를 참고해 .env 편집 (기존 파일의 키는 유지)
# API_KEYS에 쓸 비밀키 생성 예시 (출력값은 .env에만 저장)
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
# .env 편집 후
npm run fixtures
npm run build
npm start
# 개발 중 자동 재실행: npm run dev
```

`API_KEYS`는 `{"collector-dev":"32자 이상의 무작위 비밀키"}` 형태의 JSON입니다. principal 이름은 안정적으로 유지하고 비밀키를 교체하면 같은 소유자의 기존 작업을 조회할 수 있습니다. `.env`는 Git 제외 대상입니다. API 키 인증은 개발 단계의 서버 간 인증입니다. 브라우저·모바일 앱에 이 키나 Supabase 서버 키를 넣지 마세요. 로그인·봉사자별 접근은 후속 Supabase Auth 어댑터로 교체해야 합니다.

```bash
# 다른 터미널: .env의 collector-dev 키를 입력 (shell history 노출에 주의)
read -s ONGI_API_KEY
export ONGI_API_KEY
curl -fsS http://localhost:3000/health/live
curl -fsS http://localhost:3000/health/ready
curl -i http://localhost:3000/v1/ocr/jobs \
  -H "X-API-Key: $ONGI_API_KEY" \
  -H 'Idempotency-Key: synthetic-letter-001-v1' \
  -F 'metadata={"documentId":"letter-001","documentType":"incoming_letter","pageIds":["front","back"]}' \
  -F 'files=@fixtures/page-1.png' \
  -F 'files=@fixtures/page-2.png'
# 응답의 jobId 사용
export ONGI_JOB_ID='응답의 UUID'
curl -fsS "http://localhost:3000/v1/ocr/jobs/$ONGI_JOB_ID" -H "X-API-Key: $ONGI_API_KEY"
curl -fsS "http://localhost:3000/v1/ocr/jobs/$ONGI_JOB_ID/result" -H "X-API-Key: $ONGI_API_KEY"
```

202는 모든 파일 업로드와 DB 접수 확정 후 반환합니다. 첫 조회는 queued/processing일 수 있습니다. Mock 결과에는 `provider: mock`, `[MOCK]` 텍스트, 경고가 표시됩니다. fixtures 명령은 빈 합성 이미지를 만들며 손글씨 평가 자료가 아닙니다.

Swagger: [로컬 문서](http://localhost:3000/docs), JSON: [로컬 OpenAPI](http://localhost:3000/openapi.json). 저장된 계약은 [docs/openapi.json](openapi.json), 인수인계는 [docs/API.md](API.md)입니다.

로컬 Supabase는 선택 사항입니다. 이미 Supabase CLI/Docker를 쓰는 팀은 로컬 프로젝트에서 같은 마이그레이션을 적용하고 로컬 URL·서버 키로 연결할 수 있습니다. 이 저장소는 로컬 Supabase 실행을 전제로 하지 않습니다.

## 기본 처리: CLOVA + Gemini

NAVER Cloud에서 **General OCR** 도메인을 생성하고 한국어 및 API Gateway 연동을 설정합니다. OCR Builder에서 발급한 **`/general`로 끝나는 Invoke URL 전체**와 Secret Key를 서버에 설정합니다.

```dotenv
OCR_PROVIDER=clova_gemini
GEMINI_API_KEY=YOUR_SERVER_ONLY_GEMINI_KEY
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_TIMEOUT_MS=60000
GEMINI_MAX_OUTPUT_TOKENS=4096
CLOVA_INVOKE_URL=https://YOUR_ENDPOINT.apigw.ntruss.com/custom/v1/YOUR_DOMAIN/YOUR_SECRET_PATH/general
CLOVA_SECRET=YOUR_OCR_SECRET
```

**기존 DB는 먼저 [추가 SQL](../supabase/migrations/202610310002_clova_gemini.sql)을 SQL Editor에서 한 번 실행해야 합니다.**

페이지마다 CLOVA로 초안을 추출하고, 같은 OCR용 PNG 이미지와 초안을 Gemini에 함께 보내 최종 전사문을 만듭니다. 모델은 비용을 제한하기 위해 `gemini-3.5-flash-lite`로 고정합니다. 이미지와 OCR 초안은 전사 데이터로만 취급하며 요약·윤문을 요청하지 않습니다.

`result.text`는 최종문, `result.sourceOcr`는 CLOVA 초안과 원래 좌표, `result.uncertain`은 모델이 보고한 불확실 구간입니다. 최종문 `regions`는 줄 단위이며 `vertices: []`, `confidence: null`입니다. 최종문과 초안의 좌표를 연결해 사용하지 마세요. 모든 결합 결과는 `needs_review`이며 확실하다고 보고한 구간도 오독이 있을 수 있습니다.

Gemini가 실패하거나 응답이 잘리면 완료로 위장하지 않고 `GEMINI_*` 오류로 기존 재시도/실패 흐름을 따릅니다. 임시 429/5xx/네트워크/timeout만 재시도하며 잘림·인증·잘못된 출력은 즉시 실패합니다. 각 페이지 시도마다 CLOVA와 Gemini를 한 번씩 호출하므로 Gemini 실패 후 작업 재시도 시 CLOVA 비용도 다시 발생할 수 있습니다. 완료된 페이지는 다시 처리하지 않습니다. 단계 중간의 체크포인트는 저장하지 않습니다.

`LEASE_SECONDS`는 두 timeout 합계보다 15초 이상 길어야 합니다(기본 120초, 30초+60초). 이 조건을 시작 시 검증합니다. `OCR_PROVIDER=mock`은 합성 테스트, `OCR_PROVIDER=clova`는 기존 작업 처리/비교용으로 명시해서 사용할 수 있습니다. 기본값은 `clova_gemini`입니다.

서버를 재시작한 뒤 **새 Idempotency-Key**로 손편지를 접수합니다. 기존 작업은 생성 당시 공급자에 고정되며 해당 공급자로 설정된 Worker만 가져갑니다. 공급자 모드를 바꾸어도 기존 결과를 Mock/실제로 재해석하지 않습니다.

서버가 V2·ko JSON 요청에 PNG Base64 데이터를 넣어 페이지별로 전송하고 `X-OCR-SECRET` 헤더를 사용합니다. 공개 이미지 URL을 만들지 않습니다. URL은 설정된 NAVER API Gateway HTTPS 주소만 허용하고 리다이렉트를 거부합니다. 공급자 실패 시 Mock으로 대체하지 않습니다. CLOVA timeout은 기본 30초, Gemini는 60초입니다.

공식 문서 확인일 2026-10-31: [General OCR 요청·응답](https://api.ncloud-docs.com/docs/en/ai-application-service-ocr-ocr), [인증·오류 코드](https://api.ncloud-docs.com/docs/en/ai-application-service-ocr), [서비스 전제·호출 권장량](https://guide.ncloud-docs.com/docs/en/clovaocr-spec). 문서의 1회 1이미지·50MB 한도보다 엄격한 자체 10MiB 제한을 사용합니다. 계정당 권장 호출량 1tps를 고려해 프로세스 내 호출 간격을 기본 1100ms로 두었습니다. **초기 운영은 Worker 하나**를 권장합니다. 여러 프로세스 간 전역 호출 속도 제어는 별도 구현이 필요합니다.

실제 편지 전송 전 온기와 데이터 처리 허용 범위·외부 OCR 사용·보관 정책을 확인해야 합니다. 테스트 통과로 인식 정확도나 편지 내용의 안전성을 주장하지 않습니다.

## 구조 및 장애 복구

- `apps/api/src/modules/ai/ocr/`: OCR 모듈·서비스·단독 API·설정·이미지 처리·공급자 어댑터.
- `apps/api/src/modules/ai/analysis/`: 답장 전후 분석 계약·접수/조회·독립 작업 Worker·가이드별 분석기 인터페이스.
- `apps/api/src/modules/ai/jobs/`: 영속 작업 접수/조회, Worker, DB 작업 계약, 보관 만료 정리.
- `apps/api/src/platform/common/`: API 키 인증, 민감 상세를 제외한 오류 처리, 의존성 토큰.
- `apps/api/src/modules/ai/supabase.ts`: 서버 전용 DB/Storage 어댑터, manifest 기반 정리.
- `apps/api/src/app.ts`, `apps/api/src/ocr-main.ts`: 전체 작업 서버와 OCR 단독 서버 구성.
- `apps/api/src/platform/http-setup.ts`: 공통 HTTP 설정과 Swagger 구성.

OCR의 이미지 품질 결합과 호출 간격·동시 처리 제한은 두 API가 공유하는 `OcrService` 한 곳에서 관리합니다. 자세한 경계와 실행법은 [OCR 모듈 안내](OCR_MODULE.md)를 참고하세요.

작업을 DB에 먼저 예약하며 페이지별 저장 경로 manifest도 같은 트랜잭션에 기록합니다. 업로드가 모두 끝나기 전 Worker가 가져가지 않습니다. 한 파일 업로드가 실패해도 manifest가 남아 정리할 수 있습니다. 접수 확정 응답이 유실되면 같은 키로 재조회할 수 있습니다. 동시 업로드 중인 동일 요청에는 409 `UPLOAD_IN_PROGRESS_RETRY_LATER`를 주며 잠시 후 재전송합니다. 202를 받지 못한 업로드는 15분 예약 유효기간과 추가 60초(진행 중 I/O 대기) 이후 정리됩니다. 그 전에는 같은 키의 새 업로드를 시작하지 않습니다.

`FOR UPDATE SKIP LOCKED`로 작업을 획득하고 임대 토큰·만료·시도 횟수를 기록합니다. 각 페이지 처리 전 임대를 갱신하고 결과 저장·마무리 시에도 유효한 토큰을 확인합니다. DB 장애는 임대를 방치해 다음 Worker가 복구하도록 하며 오래된 Worker가 새 결과를 덮어쓰지 못합니다. 처리 완료 페이지는 재실행하지 않고 미완료 페이지만 이어갑니다. 최대 시도 소진 후 임대가 만료된 작업도 최종 failed/partial_failed로 전환합니다.

재시도는 기본 최대 **작업 획득 3회**(페이지별 별도 3회가 아님), 지연 10·20초입니다. 공급자 401/403, 잘못된 입력·설정, quota `0023`, 배포 설정 `1021`은 즉시 실패합니다. 429·`0025`, timeout, 네트워크·일시 5xx 및 인식 처리 ERROR는 제한 재시도합니다. 한 페이지 실패도 전체 결과에 드러납니다. 외부 호출이 성공했지만 저장 전에 프로세스가 죽으면 다시 호출될 수 있습니다. **공급자 exactly-once/중복 과금 방지는 보장하지 않습니다.**

준비 확인은 DB 접근 및 버킷 존재·비공개 설정을 검사합니다. CLOVA로 유료 요청을 보내지는 않습니다. Worker 활성·처리 지연 감시는 후속 운영 모니터링이 필요합니다. 종료 시 현재 작업을 기다리지만 강제 종료 시 임대 복구가 적용됩니다.

## 이미지·좌표·품질

JPEG·PNG만 지원하며 HEIC·PDF·다중 프레임 입력은 거부합니다. 확장자·사용자 MIME을 신뢰하지 않고 시그니처와 Sharp 디코딩을 확인합니다. 원본(메타데이터 포함)은 비공개로 보존하고 OCR용 PNG는 방향 보정 후 메타데이터를 제거합니다. 이 구분은 원본 손실을 막기 위한 것이며 원본 EXIF도 개인정보로 취급합니다.

좌표는 **OCR용 PNG의 좌상단 원점, 픽셀 단위**입니다. 원본 크기·EXIF orientation(1–8, 반사 포함)·처리 후 크기와 `exif_auto_orient` 변환 정보를 보존합니다. 크기 변경·crop은 없습니다. 프런트엔드는 처리 PNG 좌표계를 쓰거나 EXIF 역변환으로 원본 좌표를 계산해야 합니다. 원본 보기와 하이라이팅 UI·변환 함수는 이번 범위에 없습니다.

낮은 해상도, 축소한 grayscale 영상의 Laplacian 분산, 극단적 명암 비율로 경고만 만듭니다. 빈 종이·균일 배경도 흐림/노출 경고를 유발할 수 있어 실측 정확도를 주장하지 않습니다. 이 값은 정답 확률이나 내용 판정이 아닙니다. 기울기·원근·종이 경계·그림자 보정, 흑백화·노이즈 제거는 미지원입니다. 품질 검사에 쓰는 축소·grayscale은 실제 OCR 입력에 적용하지 않습니다. 기본값은 `apps/api/src/platform/config.ts`와 `apps/api/src/modules/ai/ocr/ocr.config.ts`에 있고 운영 전 합성 손편지로 조정해야 합니다.

## 보관·삭제·보안 운영

`RETENTION_DAYS=7`은 **개발 임시값**입니다. 실제 정책은 온기와 합의하세요. 만료 후 API는 404를 반환하고 Worker는 새로 획득하지 않습니다. Worker 활성 시 정리 작업이 파일을 먼저 삭제하고 DB 행/결과를 cascade 삭제합니다. 정리 대상은 삭제 표식을 먼저 기록해 조회·결과 쓰기를 막습니다. 실패하면 manifest를 남겨 다음 실행에서 재시도합니다. 페이지 객체는 삭제가 멱등적입니다.

```bash
# Worker를 끄고 API만 실행하거나 수동 정리가 필요할 때
npm run cleanup
```

한 번에 최대 50건을 정리합니다. `WORKER_ENABLED=false`면 자동 정리도 꺼지므로 cleanup을 주기 실행해야 합니다. 대량 삭제 시 반복 실행하세요. 긴급 개별 삭제는 SQL Editor에서 `update public.ocr_jobs set expires_at=now() where id='대상 UUID';` 후 cleanup을 실행합니다. DB 행부터 직접 삭제하면 Storage manifest를 잃으므로 피하세요. Supabase 백업·PITR와 공급자 측 이력 보관은 이 삭제로 통제되지 않으며 별도 정책을 확인해야 합니다.

RLS를 활성화하고 anon/authenticated의 테이블·RPC 접근을 취소했습니다. RPC는 service_role만 실행하며 SECURITY INVOKER입니다. 버킷에는 브라우저 접근 정책을 만들지 않습니다. service_role은 RLS를 우회하므로 서버 키 유출 시 영향이 큽니다. 서버만 이 키를 읽고 API 서비스가 모든 조회를 principal로 제한합니다. Storage 경로·URL을 클라이언트에게 받거나 반환하지 않습니다.

인터넷 배포에는 TLS, 네트워크 접근 제한, 역방향 프록시의 요청 크기·요청률·동시 접속 제한을 설정하세요. 이 초기 버전은 프로세스 메모리 기반 multipart(하드 상한 20장×10MiB)를 쓰므로 신뢰된 수거 서버 대상으로 제한해야 합니다. 기본 허용 장수는 10장이며 업로드 후 설정값으로 추가 검증합니다. 공개 봉사자 업로드 전 스트리밍 업로드와 인증 주체별 quota가 다음 단계입니다. API 키·이미지·원문·추출문·공급자 응답 전문을 로그에 출력하지 않습니다. 프록시/호스팅 로그에서도 요청 body와 인증 헤더 수집을 끄세요.

## 다음 단계

[API 인수인계](API.md), [평가 절차](EVALUATION.md), [검증 기록](VERIFICATION.md)을 참고하세요. 운영 Supabase에서 동시 DB 세션·Storage 실패/정리·CLOVA 계약 테스트를 우선 수행하고, 모의 손편지 평가 후 품질 기준을 보정합니다. 이후 로그인/권한, 운영 모니터링, 동의·보관 정책을 정리한 다음 분석 기능을 추가합니다. 분석은 반드시 `(jobId, resultVersion, pageId, regionId)`를 입력으로 참조하고 전사 수정 시 새로운 버전을 만들어 이전 분석을 최신으로 보이지 않게 해야 합니다. 현재는 전사 수정 API나 분석 결과를 반환하지 않습니다.

## Gemini와 CLOVA 결합 비교 평가

Gemini 단독/결합 평가 도구를 추가했습니다. 현재 기본값은 Flash-Lite로 사진 2장 × 각 1회이며, 결과를 본 뒤 8장 반복 비교로 확장합니다. 평가 명령은 서비스 작업을 만들지 않으며, 평가 원문·결과는 `evaluation/private`에 보관합니다. 서비스는 위 결합 파이프라인을 기본으로 사용합니다. 준비·키 설정·실행·정답 검토·채점은 [Gemini 평가 안내](GEMINI_EVALUATION.md)를 참고하세요. 실제 정확도 평가는 외부 API 실행과 정답 검토 후에만 가능합니다.

## 서비스 기획과 통합 설계

[기획서와 통합 API 분석](product/PRD_ANALYSIS.md)에 두 OCR 사용처, 현재 구현과 확장 범위, 편지·답장 연결 및 직원 검수 흐름을 정리했습니다. [프로젝트 instruction 초안](product/PROJECT_INSTRUCTIONS.txt)은 프로젝트 지침에 붙여넣을 본문입니다. 기획 원본은 `docs/product/온기종기_최종기획서.pdf`에 보관합니다. 제안 API는 구현된 기능과 구분합니다.

## 답장 전후 분석 API

[분석 API 안내](ANALYSIS_API.md)에 접수·조회·상태·호출 예시를 정리했습니다. 전체 서버에는 `POST /v1/analysis/pre-reply`, `POST /v1/analysis/post-reply`, `GET /v1/analysis/jobs/:analysisJobId`가 있습니다. OCR 단독 서버에는 포함하지 않습니다.

기존 프로젝트는 먼저 `supabase/migrations/202611020001_analysis.sql`을 SQL Editor에서 한 번 실행합니다. 신규 프로젝트는 OCR 두 마이그레이션 뒤에 적용합니다. 현재 가이드라인/실제 분석기는 미등록이며 결과는 분석별 `blocked / GUIDELINE_NOT_CONFIGURED`입니다. 이 상태에서는 외부 AI를 호출하지 않습니다.

공유 MVP를 사용하면 추가 업무 마이그레이션 두 개와 별도 Private 버킷도 필요합니다. 적용 순서는 [최초 배포 체크리스트](DEPLOYMENT_TOMORROW.md)를 참고하세요.
