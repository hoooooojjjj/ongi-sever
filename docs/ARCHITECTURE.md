# 구조와 경계

## 한 저장소, 한 운영 서버

React는 화면을, NestJS는 API와 Worker를 담당합니다. 운영에서는 React 결과물을 NestJS의 `/dashboard/`에서 제공합니다. OCR·분석·업무 API가 같은 서버에서 동작해도 책임은 모듈로 나눕니다. npm workspaces와 단일 lockfile을 사용하며 Turbo·Nx·별도 Redis를 추가하지 않습니다.

```text
브라우저 → /v1/dashboard/* → 대시보드 업무 서비스 → AI 공개 진입점
                                                   ↓
                                  OCR·분석 서비스 / Worker
                                                   ↓
                                  기존 Supabase·CLOVA·Gemini
```

업무 서비스는 명시적 공유 MVP 모드에서 구현돼 있습니다. 기본 Mock 개발은 정적 연결 확인과 합성 상태를 사용하며, 직원 인증은 후속입니다. 분리 배포는 Vercel 화면과 Railway API/Worker를 사용하고 로컬 통합 서버 실행도 유지합니다.

## 담당과 의존성

| 영역          | 책임                              | 허용되는 연결                       |
| ------------- | --------------------------------- | ----------------------------------- |
| 화면          | 렌더링·사용자 입력·상태 표시      | 대시보드 API, 공통 타입             |
| 대시보드 서버 | 편지·답장 연결·직원 결정·권한     | AI 공개 진입점, 공통 서버 기능      |
| AI 서버       | OCR·분석·버전·재시도·작업 상태    | 공급자·AI 저장소·공통 서버 기능     |
| platform      | 실행·HTTP·환경변수·인증 공통 기반 | 서버 모듈 구성                      |
| contracts     | 브라우저에서도 읽을 수 있는 타입  | 외부 구현·서버 코드에 의존하지 않음 |

AI 공개 진입점은 `apps/api/src/modules/ai/index.ts`이며 `AiModule`과 `AiGateway`를 제공합니다. 전체 앱은 `DashboardModule.withAi(AiModule.register(...))`로 한 번 등록한 AI 모듈을 연결합니다. 대시보드 서버에서 공개 Gateway를 주입할 수 있으며 같은 인스턴스를 재사용합니다. 컨트롤러끼리 호출하거나 서버 자신의 HTTP API로 재호출하지 않습니다. Worker·공급자를 중복 등록하지 않습니다.

Gateway는 업무 스냅샷용 `analyzeSnapshot`과 사진 검증용 `validateImage`, 기존 `requestOcr`, `getOcrJob`, `getOcrResult`, `requestPreReply`, `requestPostReply`, `getAnalysisJob`을 제공합니다. 인증된 서버 측 사용자에 매핑된 principal을 전달하며 브라우저가 보내온 principal을 신뢰하지 않습니다. OCR 등록에는 기존 idempotency key와 파일·메타데이터를 사용합니다. OCR 및 분석의 입력·버전·소유자 검증은 기존 서비스를 통과합니다.

현재 Gateway와 기존 AI HTTP API는 있지만 직원 계정을 기존 principal에 연결하는 정책은 없습니다. 로그인 개발 시 이 매핑·기존 작업 접근 정책을 함께 정합니다.

## 인증과 데이터

- 기존 `/v1/ocr/*`, `/v1/analysis/*`는 서버 간 `X-API-Key` 인증을 유지합니다. 이를 React에 전달하지 않습니다.
- `/v1/dashboard/status`는 공개된 정적 연결 확인입니다. 비밀·직원·업무 데이터가 없습니다.
- 기본 실행에서 나머지 `/v1/dashboard/*`는 전역 HTTP 미들웨어에서 503 `DASHBOARD_AUTH_NOT_CONFIGURED`로 차단합니다. 새 컨트롤러에 인증 장식을 빠뜨려도 현재는 열리지 않습니다.
- 향후 직원 인증·허용 계정·역할·행위 권한을 구현하는 작업에서 차단기를 검증된 인증 처리로 교체합니다. 임시 API 키 또는 query parameter로 우회하지 않습니다.
- 전체 서버는 루트 `.env`를 읽습니다. 기본 개발은 `.env`를 읽지 않고 외부 Worker를 구성하지 않습니다. Vite는 화면 폴더의 환경설정만 사용하며 루트 환경파일을 공개하지 않습니다.
- 브라우저의 `VITE_*` 값은 공개됩니다. 서버 키·실제 편지·주소·연락처를 예제·로그·스크린샷에 넣지 않습니다.

## DB 소유권과 상태

기존 `ocr_*`, `analysis_*` 테이블과 RPC는 AI 영역입니다. 대시보드에서 직접 수정하지 않고 공개 서비스를 호출합니다. 업무 테이블은 `service_` 접두사를 사용하며 업무 모듈이 문서 버전·작성 회차·직원 결정·분석 실행을 관리합니다. 기존 OCR 작업이 만료돼도 업무 원본과 결과는 보존합니다.

`supabase/migrations`는 하나로 유지합니다. 적용한 SQL은 고치지 않고 날짜·순번이 있는 새 파일을 추가합니다. AI 작업 완료와 직원의 분류·승인·발송은 다른 상태입니다. 한쪽 완료를 다른 쪽 승인으로 자동 바꾸지 않습니다.

공유 DB·계약·실행 기반 변경은 PR에 영향을 적어 서로 검토합니다. import 검사는 코드 참조를 검사하며 SQL 의미나 실제 DB 권한까지 보장하지 않습니다.

## API·타입·배포 호환성

기존 OCR·분석·health·Swagger 주소와 응답·인증은 유지합니다. `packages/contracts`는 타입 전용이며 OpenAPI 생성 타입은 수동 수정하지 않습니다. 업무 API는 `/v1/dashboard` 아래에서 별도 계약을 추가합니다.

Docker는 루트 context로 빌드하며 허용한 소스·빌드 파일만 보냅니다. `.env`, SQL 운영 자료, PDF, 사진, 평가 결과, 테스트, 로컬 개발 안내는 이미지에 포함하지 않습니다. 환경변수는 실행 환경에서 주입합니다. 이미지·결과는 기존 Supabase에 저장하므로 서버 로컬 디스크를 영속 저장소로 사용하지 않습니다.

처음에는 한 인스턴스로 운영하고 다중 Worker·확장 정책은 별도로 검증합니다. 실제 외부 AI 전송·보관·직원 권한 정책은 온기 운영 기준에 맞춰 확정해야 합니다.

## 공유 MVP 예외와 버전 경계

사용자 승인으로 전체 서버의 `MVP_ENABLED=true`에서만 `/v1/dashboard/mvp`를 인증 없이 엽니다. 시연 참여자는 인증이 아니며 기본 업무 차단·기존 AI API 키 인증은 유지합니다. 기존 OCR 작업과 업무 문서 버전을 분리해 OCR 만료가 업무 자료를 삭제하지 않게 합니다. 자세한 관계·저장소 확장 지점·현재 소규모 캐시 제한은 [MVP 설계](MVP_BACKEND.md)에 있습니다.
