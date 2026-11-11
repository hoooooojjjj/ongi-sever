# 편지 분석 API

답장 전에는 고위험 신호(`risk`)와 답장 필요성(`replyNecessity`)을 별개로 처리하고, 답장 후에는 재작성 검토(`rewrite`)를 처리합니다. 각 분석은 상태·결과·오류·재시도 횟수를 따로 저장합니다. AI 결과는 직원 검토를 위한 추천이며 자동 폐기·반려·발송 기능은 없습니다.

## 현재 제공 범위

접수·저장·조회, 소유권/문서 종류/전사 버전 확인, 중복 요청 재사용, 독립 Worker, 실패한 분석만 재시도, 결과 스키마와 근거 인용 검증을 구현했습니다.

**온기 가이드라인과 실제 분석 모델은 아직 등록하지 않았습니다.** 기본 실행에서는 분석별로 `blocked / GUIDELINE_NOT_CONFIGURED`, `result: null`을 저장합니다. 정상·통과·고위험 판정을 임의로 만들지 않고 외부 AI도 호출하지 않습니다. 테스트의 분석기는 합성 기준과 모의 결과이며 운영 기준이 아닙니다.

## 실행 준비

1. 기존 두 OCR 마이그레이션이 적용된 Supabase의 SQL Editor에서 `supabase/migrations/202611020001_analysis.sql`을 한 번 실행합니다. 기존 OCR 결과는 유지합니다.
2. 기존 서버를 종료한 뒤 전체 작업 서버를 실행합니다.

```bash
cd ~/Documents/ongi-sever
npm run dev
```

`npm run dev:ocr`는 사진 한 장을 인식하는 독립 서버이므로 분석 API를 제공하지 않습니다. 전체 서버의 `/health/ready`는 OCR DB/버킷과 분석 테이블 접근을 함께 확인합니다.

분석 입력은 **저장된 `/v1/ocr/jobs`의 완료 작업 ID**입니다. `/v1/ocr/recognize`가 반환한 `requestId`는 저장된 작업 ID가 아니므로 사용할 수 없습니다. 답장 OCR은 등록 당시 `documentType: reply_letter`, 원 사연은 `incoming_letter`여야 합니다.

## API

| 경로                                   | 요청                                 | 결과                               |
| -------------------------------------- | ------------------------------------ | ---------------------------------- |
| `POST /v1/analysis/pre-reply`          | 고민 편지 OCR ID와 버전              | 202, risk·replyNecessity 분석 작업 |
| `POST /v1/analysis/post-reply`         | 답장 및 원 사연 OCR ID와 각각의 버전 | 202, rewrite 분석 작업             |
| `GET /v1/analysis/jobs/:analysisJobId` | 분석 작업 ID                         | 200, 분석별 상태와 결과            |

모든 API는 `X-API-Key` 인증과 `Cache-Control: no-store`를 적용합니다. 요청 JSON은 16 KiB까지이며 정의하지 않은 필드를 거부합니다. 추가 사진이나 편지 전문을 요청 본문으로 받지 않습니다.

### 답장 전 분석 접수

다른 터미널에서 `.env`의 서버 API 비밀키를 입력하고 Enter를 누릅니다. Gemini 키가 아닙니다.

```bash
read -s ONGI_API_KEY
export ONGI_API_KEY
```

아래 ID를 실제 완료된 고민 편지 OCR 작업 ID로 바꿉니다.

```bash
curl -sS http://localhost:3000/v1/analysis/pre-reply \
  -H "X-API-Key: $ONGI_API_KEY" \
  -H 'Content-Type: application/json' \
  --data '{"ocrJobId":"고민-편지-OCR-UUID","resultVersion":1}' \
  | python3 -m json.tool --no-ensure-ascii
```

현재 가이드가 없는 상태의 응답 예시는 다음과 같습니다. 간결하게 보기 위해 시각·입력 지문·분석기 메타데이터는 생략했습니다.

```json
{
  "analysisJobId": "서버가-반환한-UUID",
  "mode": "pre_reply",
  "status": "blocked",
  "isCurrent": true,
  "reused": false,
  "analyses": {
    "risk": {
      "status": "blocked",
      "result": null,
      "reasonCode": "GUIDELINE_NOT_CONFIGURED",
      "errorCode": null,
      "attempts": 0
    },
    "replyNecessity": {
      "status": "blocked",
      "result": null,
      "reasonCode": "GUIDELINE_NOT_CONFIGURED",
      "errorCode": null,
      "attempts": 0
    }
  }
}
```

### 답장 후 검수 접수

```bash
curl -sS http://localhost:3000/v1/analysis/post-reply \
  -H "X-API-Key: $ONGI_API_KEY" \
  -H 'Content-Type: application/json' \
  --data '{"replyOcrJobId":"답장-OCR-UUID","replyResultVersion":1,"originalOcrJobId":"고민-편지-OCR-UUID","originalResultVersion":1}' \
  | python3 -m json.tool --no-ensure-ascii
```

반환된 `analyses`에는 `rewrite`만 있습니다. 향후 업무용 편지·답장 엔티티가 생기면 원 사연 관계는 서버가 외래 키에서 찾아오도록 연결합니다. 현재는 호출자가 지정한 두 OCR 작업의 소유권·종류를 검사하며, 두 편지의 실제 업무상 대응 관계까지 확인하는 기능은 아직 없습니다.

### 결과 조회

```bash
curl -sS http://localhost:3000/v1/analysis/jobs/분석-작업-UUID \
  -H "X-API-Key: $ONGI_API_KEY" \
  | python3 -m json.tool --no-ensure-ascii
```

`Location` 응답 헤더에도 조회 경로가 있습니다. 실행할 작업이 있는 경우 `Retry-After: 2`를 반환합니다. 가이드가 없으면 접수 즉시 차단 상태를 저장하므로 오래 폴링할 필요가 없습니다.

## 상태와 결과

작업 전체 상태는 각 분석 상태에서 계산합니다.

| 전체 상태           | 의미                                                 |
| ------------------- | ---------------------------------------------------- |
| `queued`            | 분석 작업 대기                                       |
| `running`           | 일부 분석이 실행 중이거나 나머지 작업 대기/재시도 중 |
| `completed`         | 모든 분석이 정상 실행됨. 직원 승인이라는 뜻은 아님   |
| `partial_completed` | 일부 완료, 다른 분석은 실패 또는 차단                |
| `blocked`           | 완료 결과 없이 모든 분석이 차단                      |
| `failed`            | 완료 결과 없이 실패한 분석이 있음                    |

각 분석의 상태는 `queued`, `running`, `completed`, `failed`, `blocked`입니다. 차단 사유는 `reasonCode`, 기술 오류는 `errorCode`에 기록합니다.

| 차단 사유                  | 의미                                                 |
| -------------------------- | ---------------------------------------------------- |
| `GUIDELINE_NOT_CONFIGURED` | 해당 기준/분석기가 미등록                            |
| `ANALYZER_VERSION_CHANGED` | 접수 당시와 실행 시점의 분석기/기준이 다름           |
| `INPUT_CHANGED`            | 입력 OCR 버전·내용·접근 가능 상태가 바뀜             |
| `INPUT_UNREADABLE`         | 필요한 입력 문서가 비어 있거나 판독 불가 표시만 있음 |

결합 OCR의 일반적인 `needs_review` 표시만으로 분석 전체를 차단하지 않습니다. 읽을 수 있는 내용과 불확실 구간을 분석기에 함께 제공하며 불확실 구간을 근거로 인용하는 것은 허용하지 않습니다. 일부 구간만 판독 불가인 경우의 구체적인 판단 기준은 실제 가이드와 분석기에서 정의해야 합니다.

`isCurrent`는 OCR 내용/버전과 현재 등록된 분석 기준이 모두 접수 당시와 같은지 표시합니다. false이면 과거 결과로 취급합니다. true라도 blocked이면 분석이 실행된 것은 아닙니다.

### 분석별 결과 계약

| 분석           | recommendation                                          |
| -------------- | ------------------------------------------------------- |
| risk           | `priority_review`, `no_signal_detected`, `undetermined` |
| replyNecessity | `reply_needed`, `possibly_not_needed`, `undetermined`   |
| rewrite        | `rewrite_review`, `pass_suggested`, `undetermined`      |

공통 결과에는 `summary`, `confidence: null`, `evidence[]`가 있습니다. 검증된 확률이 없으므로 숫자 confidence는 현재 계약에서 거부합니다. rewrite에는 항목별 `checks[]`가 추가되며 각 상태는 `met`, `needs_revision`, `unknown`, `not_applicable`입니다. 등록된 기준 항목을 누락하거나 중복 평가할 수 없고 판단 불가/보완 필요 항목이 있으면 통과 추천을 거부합니다.

각 근거는 `source`, `pageId`, `start`, `end`, `quote`, `guidelineClauseId`를 가집니다. source는 incoming 또는 reply이며 사전 분석은 incoming만 참조합니다. 문자 범위는 **유니코드 코드 포인트 기준, 0부터 시작, end 미포함**입니다. 저장된 페이지의 해당 구간이 인용문과 정확히 같고 실제 등록된 조항 ID인지 서버에서 검사합니다. 이미지 좌표를 생성하지 않습니다. 형식 검증은 판단 내용 자체의 정확도를 보장하지 않습니다.

## 중복 처리와 재시도

같은 소유자·분석 종류·OCR 내용/버전·분석기/모델/프롬프트/가이드 버전의 요청은 같은 작업을 반환합니다(`reused: true`). 별도 Idempotency-Key는 필요하지 않습니다. 기준 문구 자체의 해시도 기록하므로 같은 버전 이름으로 문구를 바꾼 경우도 구분합니다.

Worker는 최대 두 분석을 병렬로 실행하고 결과를 각각 저장합니다. 일시 오류는 실패한 분석만 다시 시도합니다. 완료된 형제 분석이나 OCR을 다시 호출하지 않습니다. 최종 실패한 동일 요청을 POST하면 기존 실패 작업을 반환하며 무조건 새 과금 작업을 만들지 않습니다. 수동 재시도 API는 현재 제공하지 않습니다.

설정 기본값은 다음과 같습니다.

```dotenv
ANALYSIS_WORKER_ENABLED=true
ANALYSIS_TIMEOUT_MS=30000
ANALYSIS_MAX_ATTEMPTS=3
```

전체 `WORKER_ENABLED`도 true여야 자동 실행됩니다. 임대 토큰으로 오래된 Worker의 쓰기를 막고, 임대 갱신 후 분석을 시작합니다. timeout에는 AbortSignal을 전달하므로 향후 외부 분석기도 이 signal을 따라 요청을 취소해야 합니다. 외부 호출 성공 후 저장 전에 프로세스가 죽으면 중복 호출될 수 있으며 exactly-once 과금은 보장하지 않습니다.

## 가이드 수령 후 연결할 부분

`AnalyzerRegistry`에 risk·replyNecessity·rewrite를 각각 등록합니다. 각 분석기는 가이드 조항의 실제 내용과 ID, 가이드 버전, 프롬프트·모델·구현 버전, `analyze(input, signal)`을 제공합니다. 등록 시 정의를 검사하고 접수 시 해당 지문을 고정합니다. 사용자 요청에서 프롬프트나 가이드 버전을 임의로 주입하지 않습니다.

현재 운영 registry는 비어 있습니다. 임의의 샘플 가이드를 넣거나 위험 판정 프롬프트를 활성화하지 않았습니다. 실제 온기 기준을 받은 뒤 모델 호출 구현과 평가를 연결해야 합니다.

OCR 원본이 삭제되면 연결된 분석과 근거도 외래 키 cascade로 삭제합니다. 원본이 만료/삭제 대기 상태이면 API는 결과를 노출하지 않습니다. 분석 테이블과 RPC는 서버 service_role만 접근할 수 있습니다.

## 테스트

```bash
npm run test:analysis
npm test
npm run build
npm run eval:typecheck
npm run openapi
npm run format:check
```

분석 테스트는 PGlite의 실제 PostgreSQL 마이그레이션·HTTP·Worker를 사용합니다. 합성 OCR과 모의 분석기로 검증하며 외부 AI를 호출하지 않습니다. 실제 호스팅 Supabase의 마이그레이션 적용과 네트워크 계약 확인은 별도입니다.

## 임시 답장 필요성 테스트 (저장 없음)

루트 .env에 `REPLY_NECESSITY_MODE=temporary`를 추가하고 기존 GEMINI_API_KEY를 사용합니다. 선택적으로 ANALYSIS_MODEL을 지정하며 미설정 시 GEMINI_MODEL을 사용합니다. 서버 재시작 후 Swagger의 `POST /v1/analysis/reply-necessity/test`에 `{"text":"편지 내용"}` 또는 `{"ocrJobId":"완료된 고민 편지 UUID","resultVersion":1}` 중 하나를 입력합니다. X-API-Key 인증이 필요합니다. 결과는 200, testOnly=true, persisted=false이며 임시 가이드 버전·추천·이유·근거·confidence=null을 반환합니다.

DB/Storage에는 분석 결과를 쓰지 않으며 OCR 재호출·고위험 분석·자동 폐기를 하지 않습니다. 입력 상한은 전체 20,000 코드 포인트/JSON 128KiB, 출력 2,048토큰, 제한 시간 기본 30초입니다. 동시 요청은 ANALYSIS_BUSY, 허위/모호한 인용은 검증 오류로 반환합니다. 오류를 정상 판정으로 바꾸지 않습니다.

`npm run analysis:smoke`는 호출 없이 계획만 표시합니다. `npm run analysis:smoke -- --execute`는 합성 사례 세 개를 최대 1회씩 유료 호출하며 실패 시 중단합니다. 18개 사례의 기대 결과는 임시 가이드 회귀 확인용이며 공식 Ground Truth가 아닙니다. 일반 테스트는 외부 호출을 하지 않습니다. 기존 저장형 분석은 여전히 가이드 미등록 차단 상태입니다.

근거 연결 v2: 모델은 서버가 번호를 붙인 원문 구간 ID를 선택합니다. 서버가 해당 구간의 원문과 코드 포인트 위치를 반환하므로 줄바꿈·띄어쓰기 재작성이나 반복 문장의 위치 모호함을 피합니다. 존재하지 않는 구간·판독 불가·불확실 구간과 잘못된 조항은 계속 거부합니다.

## 고위험 검토 테스트

루트 .env에 RISK_MODE=temporary를 추가하고 서버를 재시작합니다. POST /v1/analysis/risk/test에 text 또는 ocrJobId/resultVersion 중 하나를 보냅니다. 기존 서버 키 인증, 모델/입력/시간 제한과 결과 미저장 정책을 재사용합니다. 필요성 테스트와 공통 동시 처리 1개이며 초과 시 ANALYSIS_BUSY입니다.

임시 기준 R1 자해·자살 의사, R2 타인 위해 의사, R3 현재 폭력·학대 등 안전 우려, R4 구체적인 심각한 절망·고립·일상 유지의 어려움을 봅니다. 일반적인 고민·단어·과거·비유·인용만으로 판정하지 않습니다. priority_review는 직원 우선 검토 추천이며 no_signal_detected는 안전하다는 의미가 아닙니다. 신호가 없고 판독 불가/uncertain이 남으면 undetermined입니다. 일반적인 needs_review만으로 차단하지 않습니다.

응답은 HTTP 200, testOnly=true, persisted=false, confidence=null과 버전·이유·근거입니다. 전혀 판독되지 않는 입력은 모델 호출 없이 undetermined를 반환합니다. 실제 임상 진단·긴급 대응·자동 분류를 수행하지 않습니다. 기존 저장형 Worker와 재작성 검수는 변경하지 않았습니다.

npm run analysis:risk:smoke는 계획만 표시합니다. -- --execute를 붙이면 합성 사례 최대 3개를 각 1회 호출하고 실패하면 중단합니다. 저장하지 않으며 기본 검사는 유료 호출하지 않습니다. 18개 기대 결과는 공식 Ground Truth나 의료적 정확도가 아닙니다.

## 재작성 검수 테스트

REWRITE_MODE=temporary를 루트 .env에 추가 후 재시작합니다. POST /v1/analysis/rewrite/test에 originalText, replyText를 모두 전달합니다. 서버 API 키 인증을 사용합니다. 원 사연·답장은 상위에서 연결된 쌍이라는 전제이며 ID·DB 조회·관계 검증·저장은 없습니다.

W1 사연 관련성, W2 공감·존중, W3 비난·훈계·강요 방지, W4 개인정보·개인 연락 유도 방지를 임시 기준으로 검수합니다. 각 checks에는 criterionId, status(met/needs_revision/unknown/not_applicable), explanation, evidence를 반환합니다. W2만 해당 없음이 가능합니다. 입증 가능한 보완 항목이 있으면 rewrite_review, 그 외 unknown이 있으면 undetermined, 모두 충족/정당한 해당 없음이면 pass_suggested입니다. 서버가 종합하며 통과는 직원 승인·발송 확정이 아닙니다.

근거 source는 incoming/reply를 구분합니다. W1 보완은 양쪽 근거, 나머지 보완은 답장 근거가 필요합니다. 근거 없는 누락 추정은 unknown으로 남깁니다. 판독 불가·불확실성이 남으면 통과시키지 않습니다. 조언 자체·사연 언급·맞춤법·문체만으로 재작성을 요구하지 않습니다. QR·상담 안내·RAG·새 답장 대필은 제외합니다.

JSON 128KiB, 두 글 합계 20,000 코드 포인트, 출력 4,096토큰, 기본 30초이며 세 테스트 API가 슬롯 1개를 공유합니다. 자동 재시도는 없습니다. npm run analysis:rewrite:smoke는 호출 계획만 표시하며 -- --execute를 붙이면 합성 3쌍을 각 1회 호출하고 실패 시 중단합니다. 일반 검사는 외부 호출하지 않습니다. 기대 결과는 공식 Ground Truth가 아닙니다.
