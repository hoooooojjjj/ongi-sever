# API 인수인계 v1

기본 URL `http://localhost:3000`. OCR 단독 실행·호출은 [OCR 모듈 안내](OCR_MODULE.md)를 참고하세요. 인증은 `X-API-Key`. 같은 비밀키를 공유하는 호출자는 동일 principal의 모든 작업에 접근합니다. 다른 principal 소유 작업은 404입니다. 모든 응답은 `Cache-Control: no-store`입니다.

| API                            | 계약                                                                    |
| ------------------------------ | ----------------------------------------------------------------------- |
| POST /v1/ocr/jobs              | multipart, 접수 확정 후 202 `{jobId,reused}`, Location·Retry-After 헤더 |
| GET /v1/ocr/jobs/:jobId        | 200 작업 상태·정렬된 페이지 요약                                        |
| GET /v1/ocr/jobs/:jobId/result | 200 작업 상태·정렬된 페이지 결과. 미완료 결과는 null                    |
| GET /health/live               | 200 프로세스 응답 가능                                                  |
| GET /health/ready              | DB·Private 버킷 확인, 실패 503                                          |

POST의 텍스트 필드 `metadata`는 다음 JSON 문자열이며 나머지 필드는 반복된 `files`입니다. 추가 옵션은 현재 허용하지 않습니다.

```json
{
  "documentId": "letter-001",
  "documentType": "incoming_letter",
  "pageIds": ["front", "back"]
}
```

`documentType`: incoming_letter/reply_letter. documentId는 1–128자의 영문·숫자·`_`·`-` 외부 참조이며 기존 편지 엔티티 존재 여부는 확인하지 않습니다. pageIds는 서로 다른 1–64자 영문·숫자·`_`·`-`입니다. **pageIds[i]가 multipart에서 i번째 files와 연결**됩니다. 서버 UUID pageId와 0 기반 position을 별도로 생성합니다. 파일명은 식별에 사용하지 않습니다.

`Idempotency-Key`: 필수 1–128자 공백 없는 출력 가능 ASCII. principal + 키 해시를 unique로 저장합니다. documentId/type, pageIds 순서, 원본 파일 바이트별 SHA-256과 순서를 요청 해시에 포함합니다. JSON의 키 순서는 무관합니다. 현재 허용되는 별도 OCR 옵션은 없습니다. 파일·메타데이터가 다르면 409입니다. 완료 후 공급자 모드를 바꿔도 같은 키는 기존 작업을 반환합니다. 다른 공급자로 새 처리하려면 새 키를 사용합니다. 보관 만료로 작업이 삭제되면 중복 방지 이력도 삭제됩니다. 여러 장의 텍스트를 하나의 전문으로 합쳐 반환하지 않습니다.

상태 조회 예시(결과 조회는 각 페이지에 imageInfo/result가 추가됨):

```json
{
  "jobId": "UUID",
  "documentId": "letter-001",
  "documentType": "incoming_letter",
  "status": "partial_failed",
  "provider": "clova",
  "pipelineVersion": "safe-orientation-v1",
  "resultVersion": 1,
  "createdAt": "2026-10-31T07:00:00.000Z",
  "startedAt": "2026-10-31T07:00:01.000Z",
  "completedAt": "2026-10-31T07:00:04.000Z",
  "expiresAt": "2026-11-07T07:00:00.000Z",
  "isCompleteTranscript": false,
  "pages": [
    {
      "pageId": "UUID1",
      "pageKey": "front",
      "position": 0,
      "status": "completed",
      "quality": "unverified",
      "warnings": [],
      "errorCode": null
    },
    {
      "pageId": "UUID2",
      "pageKey": "back",
      "position": 1,
      "status": "failed",
      "quality": "unverified",
      "warnings": [],
      "errorCode": "PROVIDER_AUTH"
    }
  ]
}
```

페이지 `result`:

```json
{
  "provider": "clova",
  "providerVersion": "General-V2",
  "text": "추출된 원문",
  "quality": "unverified",
  "warnings": [],
  "coordinateSpace": "processed_image_pixels",
  "regions": [
    {
      "id": "PAGE_UUID:r1",
      "text": "추출된 원문",
      "confidence": 0.91,
      "vertices": [
        { "x": 10, "y": 20 },
        { "x": 120, "y": 20 },
        { "x": 120, "y": 60 },
        { "x": 10, "y": 60 }
      ],
      "lineBreak": true,
      "needsReview": false
    }
  ]
}
```

공급자의 필드 순서·lineBreak에 따라 공백/줄바꿈만 연결합니다. 맞춤법·내용을 수정하지 않습니다. region ID는 페이지별 응답 내 필드 순서로 생성되고 저장 후 고정됩니다. 현재 resultVersion은 1입니다. 미완료 페이지 재시도 시 결과가 확정되기 전에는 region ID를 분석 근거로 사용하지 마세요.

quality는 처리 성공과 별개입니다. `unverified`는 사람이 검증하지 않았다는 의미, `needs_review`는 경고나 낮은 공급자 점수 등의 확인 필요, `no_text_detected`는 추출문 미검출, `recapture_required`는 낮은 해상도+흐림 휴리스틱에 따른 재촬영 권고입니다. no_text_detected도 처리 상태 completed일 수 있습니다. **completed/isCompleteTranscript는 정확한 전사나 안전성을 보장하지 않습니다.** confidence는 정답 확률이 아니며 0.8 임계값도 검증 전 UI 보조값입니다. 실패 페이지의 quality=unverified는 품질 평가가 없음을 뜻합니다.

오류 응답은 `{statusCode,error}`이며 내용·공급자 원문 오류는 포함하지 않습니다.

| HTTP | 대표 코드                                                                                                   |
| ---- | ----------------------------------------------------------------------------------------------------------- |
| 400  | INVALID_METADATA, PAGE_MAPPING_INVALID, CORRUPT_IMAGE, IDEMPOTENCY_KEY_REQUIRED, INVALID_REQUEST            |
| 401  | AUTH_REQUIRED                                                                                               |
| 404  | JOB_NOT_FOUND                                                                                               |
| 409  | IDEMPOTENCY_KEY_CONFLICT, UPLOAD_IN_PROGRESS_RETRY_LATER, UPLOAD_EXPIRED, JOB_DELETION_IN_PROGRESS          |
| 413  | FILE_SIZE_LIMIT, PAGE_COUNT_LIMIT, IMAGE_PIXEL_LIMIT, TOTAL_PIXEL_LIMIT, OCR_IMAGE_SIZE_LIMIT, UPLOAD_LIMIT |
| 415  | JPEG_PNG_ONLY                                                                                               |
| 503  | DB_UNAVAILABLE, STORAGE_UPLOAD_FAILED, STORAGE_PRIVATE_BUCKET_REQUIRED                                      |

작업 접수 후 공급자 오류는 조회 응답의 페이지 errorCode에 기록됩니다: PROVIDER_AUTH, PROVIDER_CONFIG_OR_INPUT, PROVIDER_QUOTA, PROVIDER_RATE_LIMIT, PROVIDER_UNAVAILABLE, PROVIDER_TIMEOUT, PROVIDER_NETWORK, PROVIDER_REJECTED, PROVIDER_RECOGNITION_ERROR/FAILED, PROVIDER_BAD_RESPONSE, STORAGE_DOWNLOAD_FAILED, WORKER_LEASE_EXHAUSTED, OCR_INTERNAL_ERROR. 일부 페이지 실패 시 결과 화면에서 실패 페이지를 반드시 표시하세요. 전체 완료 때까지 2초 이상 간격으로 상태를 조회하고 expired/404면 조회를 종료합니다.

## CLOVA + Gemini 결합 결과

기본 공급자는 `clova_gemini`, 파이프라인은 `clova-gemini-handwriting-v1`입니다. 기존 `mock`/`clova` 작업 결과는 변경하지 않습니다. 호출 URL·접수 형식은 동일합니다.

- `result.text`: 이미지와 CLOVA 초안을 함께 보고 만든 최종 전사문.
- `result.sourceOcr`: CLOVA 초안(`text`, `regions`, 원래 confidence·좌표 포함). 최종문과 좌표 대응을 보장하지 않습니다.
- `result.promptVersion`: 전사 프롬프트 버전.
- `result.uncertain`: `{quote,note}[]`, 모델 자기 보고. 빈 배열도 정확도를 보장하지 않습니다.
- 최종 `regions`: 줄 단위, `vertices: []`, `confidence: null`, `needsReview: true`. 원문 좌표를 이 줄들에 붙이지 마세요.
- `quality`: 결합 결과는 항상 `needs_review`(이미지 품질에 따라 Worker가 `recapture_required`로 높일 수 있음).
- `GEMINI_TRUNCATED`, `GEMINI_INVALID_OUTPUT`, `GEMINI_AUTH` 등은 즉시 실패. timeout·네트워크·429·5xx는 기존 제한 재시도 대상.

성공한 페이지의 최종문만 터미널에서 출력하려면:

```bash
curl -fsS "http://localhost:3000/v1/ocr/jobs/$ONGI_JOB_ID/result" \
  -H "X-API-Key: $ONGI_API_KEY" \
  | python3 -c 'import json,sys; d=json.load(sys.stdin); print("\n\n".join((p.get("result") or {}).get("text", "") for p in d["pages"]))'
```

처리 상태는 별도 상태 API로 확인하세요. 미완료/실패 페이지의 텍스트는 이 명령에서 빈 문자열로 표시됩니다.

## 단독 OCR 테스트 API

`POST /v1/ocr/recognize`는 `file` 필드로 사진 한 장을 받고 HTTP 200으로 최종 전사문과 품질 정보를 바로 반환합니다. `X-API-Key` 인증을 사용하며 작업/Storage에 저장하지 않습니다. `Idempotency-Key`와 metadata는 필요하지 않습니다. 재호출은 새 공급자 요청입니다.

`npm run dev:ocr`로 Supabase 없이 실행하거나 전체 서버에서 같은 API를 호출할 수 있습니다. `text`, `provider`, `providerVersion`, `promptVersion`, `quality`, `warnings`, `uncertain`, `imageInfo`, `requestId`를 반환하고 초안 전문/좌표는 생략합니다. 기존 비동기 `/v1/ocr/jobs` 계약은 유지합니다.

## 답장 전후 분석 API

완료된 영속 OCR 작업을 입력으로 `POST /v1/analysis/pre-reply`와 `POST /v1/analysis/post-reply`를 호출하고 `GET /v1/analysis/jobs/:analysisJobId`로 결과를 조회합니다. 분석 기준이 없는 현재는 각 분석이 blocked이며 성공 판정을 생성하지 않습니다. 요청 JSON·상태·가이드 연결 방법은 [분석 API 계약](ANALYSIS_API.md)을 참고하세요.

## Swagger에서 테스트

전체 서버는 `npm run dev` 후 `http://localhost:3000/docs`에서 확인합니다. `npm run dev:ocr`는 같은 주소에 OCR 단독 문서만 제공합니다. OpenAPI JSON은 `/openapi.json`입니다.

1. Authorize에 `.env`의 `API_KEYS` 안에 있는 서버 비밀값을 입력합니다. Bearer 접두사는 붙이지 않으며 Gemini/CLOVA 키가 아닙니다.
2. OCR 단일 테스트·OCR 작업·편지 분석·상태 확인 중 필요한 API를 엽니다.
3. Try it out을 누르고 파일이나 JSON을 입력한 뒤 Execute로 요청합니다.

분석 요청 예시의 UUID는 실제 완료된 영속 OCR 작업 ID로 교체해야 합니다. OCR 단일 테스트의 requestId는 사용할 수 없습니다. 현재 가이드 미등록 응답은 예시에도 blocked로 표시합니다. OCR 작업 기본 metadata는 파일 한 장과 대응하며 여러 페이지일 때 pageIds와 files 순서를 맞춰야 합니다.

API 키는 문서 예시에 포함하지 않고 브라우저 영구 저장도 활성화하지 않습니다. Swagger가 외부 validator로 문서를 보내지 않도록 설정했습니다. 현재 접속 서버를 기준으로 요청하므로 개발 포트나 배포 주소가 바뀌어도 문서의 서버 주소를 하드코딩하지 않습니다.

## 실행 모드 구분

이 문서의 OCR/기존 저장 분석 계약과 별도로 [공유 MVP](MVP_BACKEND.md)는 실제 업무 저장과 임시 분석을 연결합니다. 기존 저장 분석의 blocked 설명을 전체 AI 기능의 상태로 해석하지 않습니다. 배포 설정은 [가이드](DEPLOYMENT.md)를 참고하세요.
