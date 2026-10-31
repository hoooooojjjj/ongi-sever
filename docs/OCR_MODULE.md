# OCR 모듈과 단독 테스트 API

OCR은 고민 편지와 손글씨 답장에서 공통으로 사용하는 전사 모듈입니다. `src/ocr`에는 이미지 검증·방향 보정·공급자 호출·품질 표시를, `src/jobs`에는 작업 저장·재시도·조회와 정리를 둡니다. OCR만 실행할 때는 Supabase 연결이나 SQL 마이그레이션이 필요하지 않습니다.

## 단독 실행

기존 서버가 3000번 포트를 사용 중이면 해당 터미널에서 Ctrl+C로 종료한 뒤 실행합니다.

```bash
cd ~/Documents/ongi-sever
npm run dev:ocr
```

전체 작업 서버는 기존 `npm run dev`로 실행합니다. 두 모드 모두 `POST /v1/ocr/recognize`를 제공합니다. 단독 모드에는 DB 작업 API가 없습니다. 빌드한 파일로 단독 실행할 때는 `npm run build` 후 `npm run start:ocr`를 사용합니다.

환경변수는 기존 `.env`에서 읽습니다. 실제 결합 OCR에 필요한 값은 다음과 같습니다. 기존 키가 설정되어 있으면 다시 입력할 필요가 없습니다.

```dotenv
PORT=3000
API_KEYS={"collector-dev":"32자_이상의_서버_API_비밀키"}
OCR_PROVIDER=clova_gemini
CLOVA_INVOKE_URL=https://YOUR_ENDPOINT.apigw.ntruss.com/custom/v1/YOUR_DOMAIN/YOUR_SECRET_PATH/general
CLOVA_SECRET=YOUR_CLOVA_SECRET
GEMINI_API_KEY=YOUR_GEMINI_KEY
GEMINI_MODEL=gemini-3.5-flash-lite
CLOVA_TIMEOUT_MS=30000
GEMINI_TIMEOUT_MS=60000
GEMINI_MAX_OUTPUT_TOKENS=4096
```

`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, 버킷·Worker 설정은 단독 모드에서 읽거나 검증하지 않습니다. `OCR_PROVIDER=mock`을 명시하면 외부 공급자 키 없이 합성 응답으로 API 연결을 시험할 수 있습니다.

## 사진 한 장으로 호출

다른 터미널에서 실행합니다. `read -s ONGI_API_KEY`를 실행하면 입력이 보이지 않는 상태로 기다립니다. `.env`의 `API_KEYS` 안에 있는 collector-dev의 비밀키를 붙여넣고 Enter를 누르세요. Gemini 키나 CLOVA 키를 입력하는 곳이 아닙니다.

```bash
cd ~/Documents/ongi-sever
read -s ONGI_API_KEY
export ONGI_API_KEY
curl -fsS --max-time 110 \
  http://localhost:3000/v1/ocr/recognize \
  -H "X-API-Key: $ONGI_API_KEY" \
  -F 'file=@fixtures/page-2.png' \
  | python3 -m json.tool --no-ensure-ascii
```

파일 경로를 원하는 JPEG/PNG 사진으로 바꾸면 됩니다. `file` 필드로 한 장만 전송하며 `metadata`, `documentId`, `Idempotency-Key`는 필요하지 않습니다. 앞면·뒷면 등 여러 페이지를 영속 작업으로 처리하려면 기존 `/v1/ocr/jobs`를 사용합니다.

최종 텍스트만 보고 싶으면 마지막 출력 명령을 다음처럼 바꿉니다.

```bash
curl -fsS --max-time 110 \
  http://localhost:3000/v1/ocr/recognize \
  -H "X-API-Key: $ONGI_API_KEY" \
  -F 'file=@fixtures/page-2.png' \
  | python3 -c 'import json,sys; print(json.load(sys.stdin)["text"])'
```

같은 사진을 다시 POST하면 새로 OCR을 실행합니다. 위 두 예제를 모두 실행하면 총 두 번 호출됩니다. 단독 API는 이미지나 결과를 DB/Storage/파일에 저장하지 않으며 자동 재시도·멱등성 캐시가 없습니다. 실제 공급자 모드에서는 각 요청에 CLOVA 1회와 Gemini 1회가 호출될 수 있습니다.

브라우저에서 [Swagger](http://localhost:3000/docs)를 열고 Authorize에 서버 API 키를 넣은 뒤 `POST /v1/ocr/recognize`에서 파일을 선택하는 방법도 사용할 수 있습니다.

## 응답과 오류

성공하면 HTTP 200으로 다음 필드를 반환합니다.

| 필드                           | 의미                                                        |
| ------------------------------ | ----------------------------------------------------------- |
| `requestId`                    | 이번 호출의 UUID. 저장된 작업 ID가 아님                     |
| `text`                         | 최종 전사문                                                 |
| `provider` / `providerVersion` | 실제 전사 공급자와 버전                                     |
| `promptVersion`                | 결합 모델 전사 프롬프트 버전. 해당 없는 공급자는 생략       |
| `quality` / `warnings`         | 검토·재촬영 필요성과 이미지/전사 경고                       |
| `uncertain`                    | 모델이 보고한 불확실 구간. 빈 배열도 정확도를 보장하지 않음 |
| `imageInfo`                    | 원본·처리 이미지 크기, EXIF 방향과 품질 경고                |

테스트 응답에는 CLOVA 좌표·초안 전문과 줄별 region을 넣지 않습니다. 내부 `OcrService`는 원문 검수와 기존 영속 작업에 필요한 전체 `OcrResult`를 반환합니다. 최종 전사문과 CLOVA 초안의 좌표를 혼합하지 않습니다.

오류는 `{statusCode,error}` 형식입니다. 키 누락은 401, 파일 누락/손상/예상 밖 필드는 400, 용량·픽셀 한도 초과는 413, 미지원 형식은 415입니다. 공급자 오류와 `OCR_BUSY`는 503이며 민감한 공급자 메시지를 응답하지 않습니다. `OCR_BUSY`이면 기존 처리가 끝난 뒤 다시 요청하세요. Gemini가 잘리거나 실패한 결과를 CLOVA 단독 성공으로 대체하지 않습니다.

원본 파일의 최대 크기는 기본 10 MiB이며 설정으로 더 작게 제한할 수 있습니다. 처리 PNG에도 별도 크기 제한과 픽셀 제한이 적용됩니다. OCR 입력은 EXIF 방향 적용·메타데이터 제거를 거친 PNG이며 임의 crop·축소는 하지 않습니다.

## 모듈 경계와 재사용

```text
src/
  ocr/
    ocr.module.ts            Nest 모듈 등록과 의존성 구성
    ocr.service.ts           Buffer 입력, 호출 간격, 동시 처리 제한, 품질 결합
    ocr.controller.ts        파일 한 장을 받는 HTTP 테스트 API
    ocr.config.ts            Supabase와 독립적인 OCR 설정 검증
    ocr.types.ts             전사·이미지·공급자 계약
    ocr.schema.ts            OCR HTTP 응답 문서
    image.processor.ts      이미지 검증과 방향 보정
    providers/              CLOVA·Gemini·결합·Mock 어댑터
  jobs/                     영속 작업 접수·조회·Worker·정리
  common/                   API 키 인증·안전한 오류·DI 토큰
  supabase.ts               DB/Storage 어댑터
  app.ts                    전체 작업 서버 구성
  ocr-main.ts               OCR만 실행하는 진입점
  http-setup.ts             두 서버의 공통 HTTP·Swagger 설정
```

`OcrModule.register(config)`를 앱의 공유 모듈에서 한 번 등록하고 `OcrService`를 필요한 업무 모듈에 제공합니다. 고민 편지와 답장이 각각 공급자 클라이언트를 새로 만들지 않습니다.

```typescript
// OcrModule이 제공된 Nest 서비스에서 사용합니다.
constructor(private readonly ocr: OcrService) {}

// HTTP·DB와 무관한 Buffer 입력입니다.
const { requestId, imageInfo, result } = await this.ocr.recognize(imageBytes);
const transcript = result.text; // 업무 로직에 전달합니다.
```

기존 Worker는 DB에 이미 저장한 처리 PNG와 이미지 정보를 `recognizePrepared`에 넘깁니다. 공급자 호출 직전에 임대를 갱신하는 콜백도 전달합니다. 이미지 재처리나 Worker 안의 별도 품질 결합 로직은 없습니다. 작업 재시도와 결과 저장은 계속 Worker가 담당합니다.

OCR 서비스는 프로세스 안에서 한 번에 한 요청만 처리하고 공급자 호출 간격을 유지합니다. 요청을 무제한 대기열에 쌓지 않으며 동시에 들어온 호출은 `OCR_BUSY`로 거절합니다. 여러 프로세스/인스턴스 사이의 전역 호출량 제어는 포함하지 않으므로 같은 공급자 계정으로 여러 서버를 동시에 구동할 때는 별도 제어가 필요합니다.

## 검증

```bash
npm run test:ocr
npm test
npm run build
npm run eval:typecheck
npm run openapi
npm run format:check
```

`test:ocr`는 Supabase나 실제 공급자 호출 없이 단독 HTTP API, 이미지 검증, 결합 어댑터, 오류, 동시 호출, 임대 소유권 확인을 검증합니다. 전체 테스트에는 기존 DB/Storage/Worker 흐름도 포함합니다. 평가 도구는 같은 Gemini 클라이언트를 재사용하며 기본 API 테스트가 유료 평가를 실행하지 않습니다.
