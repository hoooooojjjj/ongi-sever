# 공유 MVP 실행과 데이터 관리

## 처음 실행하기

이 기능은 하나의 공유 테스트 공간입니다. 로그인 없이 역할을 골라 사용하므로 참여자 식별자는 인증이 아닙니다. 기본 Mock 개발과 기존 서버 API 인증은 유지됩니다.

1. 기존 DB 이력 다음에 `supabase/migrations/202611180001_service_mvp.sql`, `202611180002_deployment_readiness.sql`, `202611180003_fourth_postman.sql`, `202611300001_discard_retention.sql`, `202612010001_discard_six_month_retention.sql`을 순서대로 검토하고 테스트용 Supabase에 적용합니다. 이 작업은 저장소에서 자동으로 원격 적용하지 않습니다. 마지막 마이그레이션이 없으면 휴지통의 6개월 정책이 적용되지 않습니다.
2. Supabase Storage에 `service-private` **비공개** 버킷을 만듭니다. 기존 `ocr-private`과 반드시 분리합니다. 별도 버킷 이름은 `MVP_STORAGE_BUCKET`으로 설정할 수 있습니다. 공개 버킷으로 만들지 않습니다.
3. 루트 `.env`에서 기존 Supabase·CLOVA·Gemini 설정을 유지하고 다음을 설정합니다. 키를 화면 환경변수로 복사하지 않습니다.

```dotenv
MVP_ENABLED=true
MVP_STORAGE_BUCKET=service-private
OCR_PROVIDER=clova_gemini
REPLY_NECESSITY_MODE=temporary
RISK_MODE=temporary
REWRITE_MODE=temporary
WORKER_ENABLED=true
```

4. `npm ci` 후 `npm run dev`(또는 `npm run dev:mvp`)를 실행하고 <http://localhost:5173/dashboard/>를 엽니다. 전체 서버만 실행한다면 `/dashboard/?backend=api`로 해당 탭의 API 모드를 선택할 수 있고 `?backend=mock`으로 돌아갑니다.
5. 상단 **간단 편지 접수**에서 사진 또는 임시 텍스트를 등록합니다. 직원은 바로 진입하며 우체부는 테스트 참여자만 선택합니다. 인증·SMS를 구현하지 않았습니다. 봉사자 기존 묶음 화면도 API 어댑터에 연결됩니다.

운영 형태의 로컬 통합 빌드는 `npm run build && npm start`이며 `MVP_ENABLED=true`에서 `/dashboard/?backend=api`로 진입합니다. 원격 배포는 별도 작업입니다.

## 전체 체험

- 간단 접수에서 JPEG/PNG 1~10장을 순서대로 등록합니다. 여러 통은 봉사자 화면에서 각각 묶습니다. 임시 텍스트는 OCR을 생략한 입력임을 표시합니다.
- 직원 목록에서 실제 OCR·필요성·고위험 처리 상태를 봅니다. 원 사연 상세의 처리 결과에서 두 분석을 각각 확인합니다.
- 직원이 카테고리를 선택해 일반/고위험/답장 불필요를 확정하거나 보류합니다. 일반 편지만 우체부에게 열립니다. 실패한 분석을 직접 검토할 때는 기존 직접 확인 입력을 사용합니다.
- 우체부 역할에서 한 편지를 선택합니다. 다른 브라우저의 우체부는 같은 편지를 중복 선택할 수 없습니다.
- 원 사연과 연결된 답장 사진 또는 임시 텍스트를 제출합니다. 답장 OCR 후 해당 원 사연 버전과 함께 재작성 분석을 수행합니다.
- 직원이 통과/수정 요청/반려합니다. 수정은 같은 답장의 새 버전이고 반려 후 다른 우체부는 새 작성 회차입니다. 통과는 발송 대기일 뿐 실제 발송하지 않습니다.
- 고위험군 회의·담당자·재논의는 기존 화면의 흐름을 서버에 보존합니다. 7일 경과는 검토 기한 표시입니다.

## 구조와 확장 지점

`화면 → PrototypeDataService의 HTTP/캐시 어댑터 → 업무 명령/조회 → 도메인 규칙 → 트랜잭션 저장소`로 연결합니다. AI는 `AiGateway`의 스냅샷 판단만 사용하며 AI 공급자/저장소를 업무 모듈에서 import하지 않습니다.

업무 테이블은 폴더·편지·선택 회차·답장·문서 버전·제출 버전·분석 실행·업무 이벤트·회의·접수 확인·요청 중복 방지·사진 업로드 명세로 분리합니다. 기능 payload는 JSONB이며 관계/버전/활성 선택은 PostgreSQL FK·고유 인덱스·행 버전으로 검사합니다. 전체 상태 JSON 한 행에 저장하지 않습니다. 완료 문서·업무 이벤트·제출 버전은 덮어쓰지 않습니다. 예외로 직원이 답장 불필요로 확정한 편지는 6개월 보관 후 Worker가 원본 이미지와 편지 관련 행을 영구 삭제합니다. Worker가 꺼져 있으면 자동 삭제가 실행되지 않습니다.

- 내부 ID는 UUID, 사람용 편지 코드는 별도로 보관합니다.
- `revision`은 DB 충돌 방지용, 답장 `version`은 제출 버전입니다. 서로 다른 의미입니다.
- 수정 전 문서와 분석 근거는 그대로 보존합니다. 재작성 작업은 원 사연/답장 문서 버전을 둘 다 고정합니다.
- 업무 Worker는 큐의 한 작업만 선택하며 외부 호출 전 lease를 기록합니다. AI 호출 후 DB 충돌은 결과 저장만 재시도합니다. 중단된 AI 실행은 실패로 남겨 직원이 재시도하게 합니다. 기존 OCR 내부 재시도는 유지합니다.
- 각 실행의 완료/실패/중단 기록은 불변 시도 이력에 추가합니다. 명시적 재시도가 이전 오류를 지우지 않습니다.
- 기존 OCR 작업의 7일 만료와 별개로 업무 원본 사진·전사문·분석 결과는 자동 만료하지 않습니다. OCR 임시 작업이 완료 전에 만료됐으면 보존된 업무 원본으로 명시적으로 재시도합니다.
- 임시 가이드의 위험 신호 미검출은 안전 보장이 아니며 `undetermined`는 실패나 판독 불가와 구분합니다. 카테고리는 직원이 선택합니다. 신뢰도 확률·RAG·QR 검사는 만들어내지 않습니다.

현재 캐시 어댑터의 `snapshot`은 **소규모 MVP 공유 공간**을 위한 호환 조회입니다. 모든 자료를 서버에서 원자적으로 읽으며, 프론트의 기존 편지함·집계 로직을 유지합니다. 목록 API에는 상태/검색/커서/개수 계약을 따로 제공합니다. 자료가 늘어날 때는 조회 저장소를 조건부 SQL·전용 read model로 교체하고 화면을 페이지별 캐시로 전환해야 합니다. 쓰기 도메인·문서 ID·분석 입력 계약은 그때 변경할 필요가 없습니다. 현재 대규모 데이터/다중 서버 성능을 검증한 것으로 표시하지 않습니다.

## API 계약

Swagger의 `MVP 업무 (인증 없음)`을 확인하세요. 기본은 503 차단이며 전체 서버의 명시적 MVP 모드에서만 열립니다.

- `GET /v1/dashboard/mvp/config`: 모드·사진 제한
- `GET /v1/dashboard/mvp/snapshot?actor=staff`: 호환 화면 상태·DB 행 버전·문서·개별 실행 결과
- `GET /v1/dashboard/mvp/letters`, `/replies`: `status`, `q`, `cursor`, `limit`(1~100)
- `POST /v1/dashboard/mvp/assets`: multipart `file` 사진 한 장, 재시도에는 같은 UUID `Idempotency-Key`를 유지합니다. 반환한 `assetId`를 순서대로 제출
- `GET /v1/dashboard/mvp/runs/:runId`: 결과와 불변 실행 시도 이력
- `POST /v1/dashboard/mvp/commands/:command`: 업무 명령

명령 본문은 `{actor, requestId, versions, args}`입니다. `requestId`는 재전송에 유지하는 UUID이고 `versions`는 snapshot의 변경 대상 행 버전입니다. 충돌하면 409로 갱신을 요청합니다. 시연 참여자는 `staff`, `volunteer`, `시연 우체부 가/나/다/라`(`라`는 고위험군 답장 가능)입니다.

- `POST /v1/dashboard/mvp/commands/openLetter` (`args: { id, postmanId }`): 우체부가 담은 편지(`claimed`, `revision`)를 열람할 때 `lastOpenedAt`을 갱신합니다. `claimed` 상태 편지가 마지막 열람(`lastOpenedAt ?? selectedAt`)으로부터 14일 이상 경과하면 명령 처리 전 `expireUnopenedClaims`가 자동으로 `available` 상태로 반환하고 `자동 포기` 이력을 기록합니다.

접수 args 예시:

```json
{
  "region": "서울",
  "collectedAt": "2026-11-18T00:00:00+09:00",
  "volunteer": "시연 봉사자",
  "letters": [
    { "content": { "text": "친구와 다퉈서 마음이 무거워요. (합성 사연)" } }
  ]
}
```

사진은 `content`를 `{"pages":[{"assetId":"사진 UUID"}]}`로 바꿉니다. 답장 제출은 `{id:원사연UUID, postmanId:선택우체부, guidelines:true, content}`입니다. 두 입력 방식을 섞을 수 없습니다. 이름·이미지 URL·client principal로 AI 소유권을 결정하지 않습니다. 기존 AI 작업에는 서버가 고정한 MVP principal을 사용합니다.

## 수동 정리와 되돌리기

`npm run mvp:cleanup`은 건수와 확인 토큰만 출력하며 삭제하지 않습니다. 사진·텍스트·분석 결과는 로그에 출력하지 않습니다.

정리하려면 모든 API/Worker를 종료하고 출력된 토큰을 사용합니다:

```bash
npm run mvp:cleanup -- --execute --server-stopped --confirm=출력된토큰
```

명령은 자료가 바뀌었는지 검사하고 쓰기를 차단한 뒤 업무 버킷의 추적된 사진과 `service_` 자료를 정리합니다. 부분 실패 시 쓰기 차단을 유지하며 같은 과정을 다시 실행할 수 있습니다. 기존 독립 OCR·분석 자료와 버킷은 삭제하지 않습니다. 모든 서버를 멈춘 상태에서만 실행해야 하며 정리는 되돌릴 수 없습니다.

코드만 되돌리려면 이 브랜치의 기능 커밋을 역순으로 revert합니다. 새 테이블은 additive이며 기존 서버는 MVP 비활성 상태에서 사용하지 않습니다. DB를 무조건 drop하거나 기존 마이그레이션을 수정하지 않습니다.

## 검사 명령

- `npm run finish`: 서버·프론트 자동 테스트, 타입·빌드·문서·경계 검사
- `npm run test:browser`: 격리 Chrome의 기존 Mock 시나리오 3개
- `npm run test:mvp:browser`: 격리 합성 API 서버로 실제 화면의 전체 업무와 두 장 사진 multipart/OCR 연결 확인. 원격 DB·유료 AI는 사용하지 않습니다.
- Chrome을 찾지 못하면 `CHROME_PATH`에 실행 파일을 지정합니다. 기존 사용자 프로필에 접속하지 않습니다.

API 모드의 봉사자·우체부 미제출 사진 초안은 localStorage 용량 제한을 피하기 위해 평문 저장 대신 **기기 내 암호화 IndexedDB**(`ongi-volunteer-draft-v1` / `ongi-postman-draft-v1`, Web Crypto AES-GCM 256-bit, non-extractable key)에 임시 보관되며, 네트워크 실패·새로고침 후에도 유지되고 전송 성공 시 즉시 삭제됩니다. 텍스트 전용 간단 접수 입력은 화면 메모리에서만 유지되며, 접수 완료된 문서와 업무 상태는 서버에 보존됩니다.
