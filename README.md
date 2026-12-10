# 온기채움 (Ongi)

> **사단법인 온기**의 손편지 마음돌봄 업무를 보조하는 **모바일 웹 촬영 · AI 사전 분류/검수 · 직원 대시보드** 모노레포 플랫폼

![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.12-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19%20%2B%20Vite-61DAFB?logo=react&logoColor=black)
![NestJS](https://img.shields.io/badge/NestJS-11-E0234E?logo=nestjs&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL%20%2B%20pgvector-3FCF8E?logo=supabase&logoColor=white)

---

## 프로젝트 소개

**사단법인 온기**는 익명의 고민 편지에 자원봉사자(온기우체부)가 직접 손편지로 답장하는 시민 기반 마음돌봄 서비스입니다. 하지만 편지 수거·전달, 직원 전수 분류, 답장 전수 검수가 수작업으로 누적되면서 답장 도착까지 평균 **4~6주**가 소요되는 운영 병목이 발생합니다.

**온기채움**은 손편지의 진정성은 그대로 지키면서 반복적인 **전달 · 분류 · 검수** 과정을 디지털화·보조하기 위해 설계되었습니다.

- **핵심 원칙 (Human-in-the-Loop)**: AI는 원문 문장 근거와 기준을 제시하는 조력자이며, **모든 최종 분류·회의·검수 확정은 온기 직원**이 수행합니다. AI 답장 대필·자동 폐기·자동 승인·자동 발송은 의도적으로 범위에서 제외했습니다.

---

## 배포 링크 (공유 MVP 체험)

| 역할                        | 화면 용도                                       | 배포 주소                                                             |
| --------------------------- | ----------------------------------------------- | --------------------------------------------------------------------- |
| **온기 직원 (Web)**         | 고민 편지 분류 · 고위험군 회의 · 답장 검수      | [직원 대시보드](https://ongi-sever.vercel.app/dashboard)              |
| **자원봉사자 (Mobile Web)** | 수거 지역/우편함 선택 · 편지 촬영 · 묶음 업로드 | [봉사자 촬영 화면](https://ongi-sever.vercel.app/dashboard/upload)    |
| **온기우체부 (Mobile Web)** | 사연 탐색·선택 · 손편지 답장 촬영·제출          | [우체부 모바일 화면](https://ongi-sever.vercel.app/dashboard/postman) |

> **안내**: 위 주소는 시연·테스트용 **인증 없는 공유 MVP 환경**입니다. 실제 개인정보(실명·주소·연락처)나 실제 사연 편지를 업로드하지 마세요.

---

## 서비스 업무 흐름

```mermaid
flowchart LR
  V["1. 자원봉사자 (Mobile Web) - 수거 편지 촬영 및 등록"]
  S1["2. 온기 직원 (Web) - OCR·AI 사전 분석 확인 및 분류 확정"]
  M["2-1. 고위험군 회의 - 안건 관리 및 대응 기록"]
  P["3. 온기우체부 (Mobile Web) - 일반 사연 선택 및 손편지 답장 등록"]
  S2["4. 온기 직원 (Web) - AI 가이드라인 대조 및 답장 검수 확정"]

  V --> S1
  S1 -->|"고위험 확정"| M
  S1 -->|"일반 편지 확정"| P
  P --> S2
  S2 -->|"수정 요청 / 반려"| P
```

| 단계                    | 사용자     | 주요 기능                                                                             |
| ----------------------- | ---------- | ------------------------------------------------------------------------------------- |
| **1. 고민 편지 접수**   | 자원봉사자 | 지역·우편함 선택, 온디바이스 ML 문서 촬영(자동/수동 셔터), 여러 장 묶음 등록          |
| **2. 사전 분석 · 분류** | 온기 직원  | OCR 전사문·회신 주소 확인, 고위험(R1~R7)/답장 필요성(T1~T5) AI 근거 검토 후 확정·보류 |
| **2-1. 고위험군 회의**  | 온기 직원  | 고위험 사연 별도 안건 관리, 대응 결과·담당자·재논의 이력 기록                         |
| **3. 답장 작성 · 등록** | 온기우체부 | 일반 확정 사연 탐색·담기(중복 선택 방지, 최대 4통), 손편지 답장 촬영·제출             |
| **4. 답장 검수 · 후속** | 온기 직원  | 원 사연과 답장 교차 비교, 4대 가이드라인(W1~W4) AI 분석 확인 후 통과·수정 요청·반려   |

---

## 시스템 아키텍처 & 기술 스택

```mermaid
flowchart TB
  subgraph Client["Frontend (Vercel)"]
    WEB["React 19 + Vite SPA - 직원 / 봉사자 / 우체부"]
    ML["On-Device ML Worker - scanic-ml WASM + AES-256 IndexedDB"]
    WEB --- ML
  end

  CONTRACTS["@ongi/contracts - OpenAPI 기반 공유 타입"]

  subgraph Server["Backend (Railway · NestJS 11)"]
    DASH["Dashboard Module - 업무 명령 · 스냅샷 · 버전 충돌 제어"]
    GW["AiGateway - AI 모듈 단일 공개 진입점"]
    AI["AI Module - OCR · 3종 분석기 · RiskRagService"]
    WORKER["Async Workers - DB 큐 기반 비동기 처리 · 백오프/재시도"]
    DASH --> GW --> AI
    WORKER --> AI
  end

  subgraph Data["Supabase"]
    PG["PostgreSQL + pgvector - 업무 테이블 · 작업 큐 · RAG 지식 DB"]
    ST["Private Storage - service-private / ocr-private 분리 보관"]
  end

  subgraph External["External AI"]
    CLOVA["NAVER CLOVA OCR - 1차 손글씨 추출"]
    GEMINI["Google Gemini - 교차 보정 · 분석 · 임베딩"]
  end

  Client -->|"HTTPS REST + Idempotency-Key"| DASH
  Client -.-> CONTRACTS
  Server -.-> CONTRACTS
  DASH --> PG
  DASH --> ST
  AI --> PG
  AI --> ST
  AI --> CLOVA
  AI --> GEMINI
```

| 영역                   | 기술 스택                                                   | 적용 목적                                                                  |
| ---------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------- |
| **Frontend**           | React 19, TypeScript, Vite 8, `scanic` 1.8, `scanic-ml` 0.2 | 앱 설치 없는 모바일 웹 촬영 및 직원 대시보드 통합 제공                     |
| **Backend**            | NestJS 11, Express, Zod 4, Sharp, Swagger(OpenAPI)          | API 서버와 백그라운드 Worker를 모듈 경계가 분리된 단일 서버로 운영         |
| **AI · OCR · RAG**     | NAVER CLOVA OCR, Google Gemini, `gemini-embedding-001`      | 한국어 손글씨 교차 판독, 문장 번호 근거 검증, 3종 독립 분석 및 벡터 검색   |
| **Database · Storage** | Supabase (PostgreSQL, `pgvector` HNSW, Private Storage)     | 관계형 업무 데이터, 낙관적 동시성 제어, 비공개 사진 보관 및 벡터 검색 통합 |
| **Monorepo · CI/CD**   | npm workspaces, Docker, Vercel, Railway, GitHub Actions     | 단일 lockfile, 자동 경계/문서/타입/빌드/컨테이너 검증                      |

---

## 핵심 구현 기술

### 1. 온디바이스 ML 문서 촬영 & 안전한 업로드

- **브라우저 내 ML 문서 검출**: `scanic`/`scanic-ml` 모델과 단일 스레드 WASM을 같은 출처(`assets/camera-ml/`)에서 로드해 프레임이나 모델을 외부 CDN으로 전송하지 않습니다.
- **Fail-safe 촬영 및 품질 점검**: 네 모서리가 600ms 이상 안정되면 자동 셔터가 작동하며, 흰 배경 위 흰 편지지처럼 경계가 불확실하면 억지로 자르지 않고 원본 전체를 유지합니다. 최종 JPEG에서 선명도·조도·글씨 후보 타일 분포를 검사합니다.
- **암호화 임시 보관 & 중복 방지**: 미제출 촬영 초안은 Web Crypto **AES-GCM 256-bit** 비추출 키로 IndexedDB에 암호화 저장되어 네트워크 단절 후에도 이어 올릴 수 있으며 전송 완료 시 즉시 삭제됩니다. 업로드는 `Idempotency-Key`로 중복 등록을 방지하고, 비공개 업무 버킷(`service-private`)을 임시 OCR 버킷(`ocr-private`)과 분리합니다.

### 2. 하이브리드 손글씨 OCR & Hallucination 차단 근거 검증

- **2단계 교차 OCR (Fail-closed)**: CLOVA OCR로 1차 글자를 추출한 뒤, Gemini가 원본 사진과 1차 결과를 교차 대조해 흘림체 오인식을 보정하고 판독 불가 구간만 `[불확실]`/`[판독불가]`로 분리합니다. 교정 실패나 응답 잘림 시 불완전한 결과로 덮어쓰지 않고 오류 처리합니다.
- **문장 번호 기반 근거 검증**: 서버가 전사문을 문장 단위로 분할해 번호표를 부여하고, AI는 허용된 문장 번호와 조항 코드만 선택하도록 제한합니다. 서버가 번호를 실제 원문·위치로 복원하며 존재하지 않는 번호나 `[판독불가]`/`uncertain` 구간을 근거로 제출하면 즉시 거부합니다.

### 3. 온기 기준 고위험군 분석 + `pgvector` RAG & 3종 독립 분석

- **고위험군 분석 (`ongi-risk-v2` + `pgvector` RAG)**: 온기 7대 판별 기준(R1~R7)과 9대 평가 체크리스트, 긴급도 Tier(`immediate_crisis` / `mental_health_review`)를 함께 출력합니다. `RiskRagService`는 56건의 추상화 지식 카드(`data/rag/risk-knowledge-seed.json`, 위험 지표 36건 + 오탐 방지 반례 20건)를 768차원 HNSW 인덱스로 검색해 **참고 전용**으로 주입하며, 오류·타임아웃 시 단독 분석으로 자동 Fallback합니다.
- **답장 필요성(T1~T5) & 답장 재작성(W1~W4) 독립 파이프라인**: 답장 전 필요성 판별과 11개 표준 카테고리 추출, 답장 후 원 사연⇄답장 교차 검수(관련성·공감·비난 방지·개인정보 유출 방지)를 독립 작업·재시도 단위로 처리합니다.

### 4. 모듈러 모놀리스 경계 강제 & 자동 검증 파이프라인

- **코드 수준 모듈 경계 검증 (`npm run architecture:check`)**: TypeScript AST를 정적 분석해 프론트엔드의 서버 코드·비밀키 참조, 대시보드 모듈의 AI 내부 직접 import(`modules/ai/index.ts`의 `AiGateway`만 허용), `@ongi/contracts`의 구현 의존을 자동으로 차단합니다.
- **계약·문서 자동 동기화 (`npm run finish`)**: Swagger 정의 → `docs/openapi.json` → `packages/contracts/src/generated/api.d.ts` → `docs/generated/*`를 자동 동기화하고, 배포 설정·아키텍처·타입·단위/통합 테스트·빌드·포맷을 한 번에 검증합니다.

---

## 저장소 구조

```text
ongi-sever/
├── apps/
│   ├── api/                 # NestJS 11 백엔드 API + 비동기 Worker
│   │   ├── src/
│   │   │   ├── modules/ai/          # OCR(CLOVA+Gemini), 3종 분석기, pgvector RAG, AiGateway
│   │   │   ├── modules/dashboard/   # 공유 MVP 업무 명령·스냅샷·도메인 규칙·접근 차단기
│   │   │   └── platform/            # 환경설정, HTTP 보안, 헬스체크, Swagger 공통 기반
│   │   └── test/            # API·OCR·분석·RAG·MVP 동시성 통합 테스트
│   └── dashboard/           # React 19 + Vite 프론트엔드
│       ├── src/
│       │   ├── app/         # 라우터, 직원 네비게이션, 전역 스타일
│       │   ├── features/    # volunteer, postman, incoming-letters, meetings, reply-review, prototype
│       │   └── shared/      # camera(온디바이스 ML), storage(AES-GCM IndexedDB), api, ui
│       └── test/            # 카메라·상태·브라우저 E2E 테스트
├── packages/
│   └── contracts/           # 프론트·백엔드 공유 타입 (@ongi/contracts, OpenAPI 자동 생성 포함)
├── data/
│   └── rag/                 # 고위험군 RAG 추상화 시드 데이터 (risk-knowledge-seed.json, 56건)
├── supabase/
│   └── migrations/          # PostgreSQL · Storage · pgvector 스키마 마이그레이션 SQL (9개)
├── deployment/              # 공개/서버 환경변수 계약(env-contract.json) 및 릴리스 설정
├── scripts/                 # 빌드, 개발 실행, AST 경계 검사, OpenAPI/문서 동기화, RAG 적재/평가
├── docs/                    # 아키텍처, API, MVP, 배포, 기능별 명세, 변경 이력 (docs/README.md)
└── .github/                 # CI/배포 검증 워크플로우, PR·이슈 템플릿
```

---

## 빠른 시작 (Quick Start)

### 사전 요구사항

- **Node.js `>= 22.12.0`** 및 npm

### 1. 의존성 설치

```bash
npm ci
```

### 2. 실행 모드 선택

#### A. 공유 MVP 모드 (기본 `npm run dev`)

루트 `.env`(참고: `.env.example`)에 Supabase 및 OCR/AI 키를 설정하고 실행합니다. 배포 서버 Worker와의 중복 처리를 방지하기 위해 기본 `npm run dev`는 로컬 Worker를 꺼두며, 로컬 Worker까지 함께 테스트하려면 `dev:mvp:worker`를 사용합니다.

```bash
cp .env.example .env   # Supabase, CLOVA, Gemini 등 값 입력
npm run dev            # React(5173) + NestJS API(3000), 로컬 Worker 비활성화
# 또는 로컬 Worker 포함 실행:
npm run dev:mvp:worker
```

#### B. 외부 키 없이 화면·업무 흐름만 확인 (Mock 모드)

Supabase·AI 키 없이 브라우저 합성 데이터로 봉사자 → 직원 → 우체부 → 직원 흐름을 체험할 수 있습니다.

```bash
node scripts/dev.mjs dashboard
```

실행 후 브라우저에서 아래 경로를 엽니다 (MVP 모드에서도 URL에 `?backend=mock`을 붙이면 해당 탭만 Mock 모드로 전환됩니다).

- 직원 대시보드: `http://localhost:5173/dashboard/`
- 봉사자 화면: `http://localhost:5173/dashboard/upload/`
- 우체부 화면: `http://localhost:5173/dashboard/postman/`
- Swagger API 문서 (전체 서버 실행 시): `http://localhost:3000/docs`

### 주요 명령어

| 명령어                                | 설명                                                                           |
| ------------------------------------- | ------------------------------------------------------------------------------ |
| `npm run dev` (`npm run dev:mvp`)     | React(`5173`) + 전체 NestJS 서버(`3000`) 공유 MVP 모드 실행 (로컬 Worker 꺼짐) |
| `npm run dev:mvp:worker`              | 공유 MVP 모드 + 로컬 비동기 OCR·AI Worker 동시 실행                            |
| `node scripts/dev.mjs dashboard`      | 외부 DB·AI 키 없이 프론트엔드 + Mock API(`3100`) 실행                          |
| `npm run dev:api` / `npm run dev:ocr` | 백엔드 API 단독 실행 / OCR 단독 테스트 서버 실행                               |
| `npm run build` && `npm start`        | 프론트+백엔드 통합 빌드 후 단일 NestJS 서버에서 API 및 `/dashboard/` 제공      |
| `npm test`                            | API·Dashboard·도구 단위/통합 테스트 실행 (외부 유료 AI 호출 없음)              |
| `npm run test:browser`                | 격리 Chrome 기반 Mock 업무 흐름 브라우저 E2E 테스트                            |
| `npm run test:mvp:browser`            | 격리 합성 API 서버 기반 멀티파트 사진 업로드·MVP 흐름 브라우저 E2E 테스트      |
| `npm run finish`                      | OpenAPI·문서·타입 동기화 + 경계·타입·테스트·빌드·포맷 전체 검증                |
| `npm run rag:seed`                    | `data/rag/risk-knowledge-seed.json`을 Supabase `pgvector`에 멱등 적재          |
| `npm run doctor`                      | Node 버전·의존성·포트 상태 점검 (비밀값 출력 없음)                             |

---

## 현재 범위 및 보안·운영 원칙

- **인증 및 접근 제어**: 기본 서버 실행에서 `/v1/dashboard/*` 업무 경로는 전역 미들웨어로 `503 DASHBOARD_AUTH_NOT_CONFIGURED` 차단됩니다. 명시적으로 `MVP_ENABLED=true`를 켠 공유 MVP 경로(`/v1/dashboard/mvp/*`)만 시연용으로 인증 없이 열리며, 기존 `/v1/ocr/*`·`/v1/analysis/*`의 서버 간 `X-API-Key` 인증은 그대로 유지됩니다. 브라우저(`VITE_*`)에는 서버 비밀키를 절대 노출하지 않습니다.
- **검증 범위 구분**: `npm test`와 `npm run finish`는 로컬 PostgreSQL(PGlite) 및 합성 데이터 기반 자동 검증이며, 실제 모바일 기기 촬영 성공률·현장 운영 정량 효과는 후속 현장 검증 과제입니다.
- **후속 운영 과제**: 실제 직원 로그인/권한(RBAC), 운영 보관·파기 정책 확정, 실기기 촬영 품질 보정 및 누적 확정 사례 기반 RAG 고도화.

---

## 문서 바로가기

전체 문서 목록은 [문서 안내 (docs/README.md)](docs/README.md)에서 확인할 수 있습니다.

- [처음 시작하기 & 문제 해결](docs/START_HERE.md)
- [아키텍처 · 모듈 경계 · DB 소유권](docs/ARCHITECTURE.md)
- [기능별 현재 상태 (자동 생성)](docs/generated/FEATURES.md)
- [API 경로 목록 (자동 생성)](docs/generated/API_ROUTES.md) · [OCR 모듈](docs/OCR_MODULE.md) · [분석 API](docs/ANALYSIS_API.md)
- [공유 MVP 설계 · 실행 · 정리](docs/MVP_BACKEND.md)
- [Vercel · Railway · Supabase 배포 가이드](docs/DEPLOYMENT.md)
- [협업 · 브랜치 · PR 워크플로우](docs/WORKFLOW.md)

---

## 팀 소개

- **프로젝트**: 온기채움 (`2026년도 2학기 창의연구실습 · Tech for Impact — 사단법인 온기`)
- **팀명**: 온기종기 (권수민 · 박인하 · 유호준 · 이현서 · 최민서)
