# 온기채움 (Ongi)

> **사단법인 온기의 직원 · 자원봉사자 · 온기우체부를 위한 손편지 수거 · AI 사전 분류/검수 · 웹 대시보드 보조 플랫폼**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.12-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19%20%2B%20Vite-61DAFB?logo=react&logoColor=black)
![NestJS](https://img.shields.io/badge/NestJS-11-E0234E?logo=nestjs&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL%20%2B%20pgvector-3FCF8E?logo=supabase&logoColor=white)

---

## 1. 프로젝트 개요

### 문제 상황

**사단법인 온기**는 누구나 익명으로 고민 편지를 보내면 자원봉사자(온기우체부)가 직접 손편지로 답장을 보내주는 시민 기반 마음돌봄 서비스입니다. 연간 약 35,000통의 손편지가 오가지만, 현장 수거·전달, 직원의 전수 분류, 답장 전수 검수가 모두 수작업으로 누적되면서 **고민 편지 발송부터 답장 수령까지 평균 4~6주(재작성 시 6주 이상)**가 소요되는 운영 병목이 발생합니다.

- **사연자**: 위로를 기다리는 시간이 길어져 정서적 지지 시점을 놓칠 수 있음
- **온기 직원**: 모든 고민 편지와 답장을 처음부터 끝까지 전수 대조·검토해야 하는 높은 업무 부담
- **온기우체부**: 누적된 편지 대기열과 재작성 시 추가 지연에 대한 부담

### 해결 아이디어

**온기채움**은 사람이 직접 쓰는 **손편지의 진정성은 그대로 유지**하면서, 운영 병목이 집중된 **전달 · 분류 · 검수** 구간을 디지털화·보조합니다.

1. **수거 현장 즉시 디지털화**: 자원봉사자와 우체부가 앱 설치 없이 모바일 웹에서 온디바이스 ML 카메라로 편지를 촬영·등록합니다.
2. **근거 기반 AI 사전 분석**: 하이브리드 OCR(CLOVA + Gemini)과 3종 독립 AI 분석(고위험군 · 답장 필요성 · 답장 가이드라인 준수)이 원문 문장 단위 근거를 추출해 검토 우선순위를 추천합니다.
3. **Human-in-the-Loop 최종 확정**: 온기 직원이 웹 대시보드에서 원문과 AI 근거를 확인하고 분류·고위험 회의·답장 검수를 최종 확정합니다.

### 핵심 가치 및 원칙

- **사람이 최종 판단합니다 (Human-in-the-Loop)**: AI는 원문 문장 근거와 기준을 제시하는 조력자일 뿐이며, **AI 답장 대필 · 자동 폐기 · 자동 승인 · 자동 발송**은 의도적으로 구현 범위에서 제외했습니다.
- **불확실함을 숨기지 않습니다 (Fail-Closed)**: 흐린 글씨나 판독 불가 구간은 추측해 채우지 않고 `[판독불가]` / 판단 유보로 직원 확인을 요청합니다.

### 기대 효과 (AS-IS vs TO-BE)

| 업무 단계          | 기존 방식 (AS-IS)                                          | 온기채움 도입 후 (TO-BE)                                              |
| ------------------ | ---------------------------------------------------------- | --------------------------------------------------------------------- |
| **사연 전달**      | 실물 편지가 본부 사무실에 도착한 뒤 열람 (1~2주 소요)      | 수거 현장에서 모바일 웹으로 촬영·등록 즉시 접수 및 분석 시작          |
| **고민 편지 분류** | 직원이 모든 원문을 처음부터 끝까지 읽어 고위험·불필요 선별 | AI가 위험 신호·문장 근거·체크리스트·참고 기준을 추천 → 직원 최종 확정 |
| **답장 검수**      | 직원이 원 사연과 손편지 답장을 수작업으로 전수 대조        | 원 사연⇄답장 4대 가이드라인(W1~W4) 사전 분석 → 직원 최종 판단         |

> **기대 경로**: 반복 분류·검수 업무 경감 → 편지 처리 시간 단축 및 사연자 대기 기간 감소 기대 → 우체부 손편지 경험 유지 및 온기의 정서지원 역량 확장 _(실제 시간 절감률 및 정확도는 현장 시범 운영을 통해 후속 측정할 대상입니다.)_

---

## 2. 데모 및 자료 링크

| 구분                               | 내용                                                  | 링크                                                                                                                                                                                                                                                                   |
| ---------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **배포 — 온기 직원 (Web)**         | 고민 편지 분류 · 고위험군 회의 · 답장 검수            | [직원 대시보드 열기](https://ongi-sever.vercel.app/dashboard)                                                                                                                                                                                                          |
| **배포 — 자원봉사자 (Mobile Web)** | 수거 지역/우편함 선택 · 온디바이스 촬영 · 묶음 업로드 | [봉사자 촬영 화면 열기](https://ongi-sever.vercel.app/dashboard/upload)                                                                                                                                                                                                |
| **배포 — 온기우체부 (Mobile Web)** | 일반 사연 선택 · 내 답장함 · 손편지 답장 촬영/제출    | [우체부 모바일 화면 열기](https://ongi-sever.vercel.app/dashboard/postman)                                                                                                                                                                                             |
| **시연 영상**                      | 역할별 전체 업무 흐름 시연 영상                       | [시연 영상 보기 (YouTube)](https://youtu.be/5f2OpTRwhUc)                                                                                                                                                                                                               |
| **소개 영상**                      | 프로젝트 배경 · 문제 해결 · 서비스 소개 영상          | [소개 영상 보기 (YouTube)](https://www.youtube.com/watch?si=jfyeaBTgg1wVerv0&v=YKrRmLe04xs&feature=youtu.be)                                                                                                                                                           |
| **최종 발표 자료**                 | 프로젝트 기획 · 아키텍처 · 기술 설명 자료             | [발표 자료 보기 (Figma)](https://www.figma.com/proto/Qv07YYwx55FEmxxyQRhIV5/%EC%B0%BD%EC%97%B0%EC%8B%A4-%EB%B0%9C%ED%91%9C%EC%9E%90%EB%A3%8C?node-id=2159-62&viewport=261%2C306%2C0.19&t=hcH2WbFtnXHuSnBo-1&scaling=contain&content-scaling=fixed&page-id=2159%3A1246) |

> **공유 MVP 이용 안내**: 위 배포 주소는 시연·평가용 **인증 없는 공유 MVP 환경**입니다. 실제 개인정보(실명·주소·연락처)나 실제 사연 편지를 업로드하지 마세요.

---

## 3. 주요 기능 및 사용 플로우

```mermaid
flowchart LR
  V["1. 자원봉사자 (Mobile Web) - 수거 편지 촬영 및 묶음 등록"]
  S1["2. 온기 직원 (Web) - OCR·AI 사전 분석 확인 및 분류 확정"]
  M["2-1. 고위험군 회의 - 안건 관리 및 대응 이력 기록"]
  P["3. 온기우체부 (Mobile Web) - 사연 선택 및 손편지 답장 제출"]
  S2["4. 온기 직원 (Web) - AI 가이드라인 대조 및 답장 검수 확정"]

  V --> S1
  S1 -->|"고위험 확정"| M
  S1 -->|"일반 편지 확정"| P
  P --> S2
  S2 -->|"수정 요청 / 반려"| P
```

### ① 자원봉사자 (Mobile Web — `/dashboard/upload`)

- **Main Flow**: 수거 지역·우편함 선택 → 실시간 자동/수동 편지 촬영 → 여러 장을 한 사연으로 묶기 → 안전 업로드
- **주요 기능**: 온디바이스 ML 문서 영역 인식·선명도 확인, 경계 불확실 시 원본 유지 Fail-safe, 기기 내 AES-GCM 256-bit 암호화 IndexedDB 임시 보관(네트워크 단절 시 이어 올림, 전송 후 자동 삭제)

<p align="center">
  <img src="docs/assets/screenshots/volunteer-capture.png" alt="자원봉사자 모바일 웹 편지 촬영 화면" width="320" />
</p>

### ② 온기 직원 — 고민 편지 분류 & 고위험군 회의 (Web — `/dashboard`)

- **Main Flow**: 접수 폴더 확인 → OCR 전사문·회신 주소 및 AI 분석 근거(고위험 R1~R7 · 9대 체크리스트 · 답장 필요성 T1~T5) 확인 → 일반 / 고위험 / 답장 불필요 확정 또는 보류 → 고위험군 회의 안건·담당자·대응 이력 관리
- **주요 기능**: 문장 번호별 원문 하이라이트와 판별 사유 1:1 연결, RAG 참고 기준 펼침 확인, 회신 주소 미기재 자동 감지, 폐기 확정 편지 6개월 보관 후 복원/만료 정책

![온기 직원 고민 편지 분류 및 고위험군 회의 화면](docs/assets/screenshots/staff-risk-meeting.png)

### ③ 온기우체부 (Mobile Web — `/dashboard/postman`)

- **Main Flow**: 카테고리별 일반 사연 탐색 → 답장할 사연 담기(중복 선택 방지, 최대 4통) → 손편지 작성 후 촬영·제출 → 수정 요청 시 피드백 확인 후 재제출
- **주요 기능**: 다른 우체부와 중복 선택 차단, 열람 시각 추적 및 미열람/장기 미작성 자동 반환, 암호화 임시 초안 저장

<p align="center">
  <img src="docs/assets/screenshots/postman-letters.png" alt="온기우체부 모바일 웹 사연 목록 화면" width="320" />
</p>

### ④ 온기 직원 — 답장 검수 (Web — `/dashboard`)

- **Main Flow**: 제출된 답장 목록 확인 → 원 사연과 손편지 답장 교차 비교 및 AI 가이드라인 4대 기준(W1 사연 관련성 · W2 공감/존중 · W3 비난/훈계 방지 · W4 개인정보/연락 유도 방지) 확인 → 통과(발송 대기) / 수정 요청 / 반려 확정
- **주요 기능**: 재작성 버전별 불변 이력 관리, 반려 시 다른 우체부에게 새 작성 회차로 전환

![온기 직원 답장 검수 화면](docs/assets/screenshots/staff-reply-review.png)

---

## 4. 시스템 아키텍처 & 핵심 구현 기술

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

### 핵심 구현 기술

1. **온디바이스 ML 문서 촬영 & 보안 업로드**: `scanic`/`scanic-ml` WASM을 같은 출처(`assets/camera-ml/`)에서 로드해 촬영 중 프레임을 외부 CDN으로 전송하지 않습니다. 600ms 안정 감지 자동 셔터, 경계 불확실 시 원본 유지 Fail-safe, Web Crypto **AES-GCM 256-bit** IndexedDB 임시 저장, `Idempotency-Key` 중복 방지 및 비공개 업무 버킷(`service-private`) 분리를 구현했습니다.
2. **하이브리드 OCR & Hallucination 차단 근거 검증**: CLOVA OCR 1차 추출본과 원본 이미지를 Gemini가 교차 대조해 흘림체 오인식을 보정(실패·잘림 시 Fail-closed)합니다. 서버가 문장별 번호표를 부여하고 AI는 허용된 문장 번호만 선택하도록 제한해, 미존재 번호나 `[판독불가]`/`uncertain` 구간의 거짓 근거를 서버에서 자동 거부합니다.
3. **고위험군 분석 + `pgvector` 3계층 RAG & 3종 독립 분석**: 7대 고위험 기준(R1~R7)·9대 체크리스트·긴급도 Tier(`immediate_crisis` / `mental_health_review`)를 구조화 출력합니다. `RiskRagService`는 768차원 `pgvector` HNSW 인덱스로 참고 기준을 검색해 **참고 전용**으로 주입하며 장애 시 단독 분석으로 자동 Fallback합니다. _(파트너 기관 데이터 보호를 위해 실제 RAG 시드 파일은 공개 저장소에 포함하지 않으며 스키마는 `apps/api/src/modules/ai/rag/rag.types.ts`에 정의되어 있습니다.)_
4. **모듈러 모놀리스 경계 강제 & 자동 검증**: TypeScript AST 검사(`npm run architecture:check`)로 브라우저의 서버 비밀키 참조와 `AiGateway` 우회 import를 자동 차단하며, `npm run finish` 한 명령으로 OpenAPI·공유 타입·경계·타입·264개 자동 테스트·프로덕션 빌드·포맷을 검증합니다.

---

## 5. 기술 스택

| 영역                   | 기술 스택                                                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **Frontend**           | React 19, TypeScript, Vite 8, `scanic` 1.8, `scanic-ml` 0.2 (ONNX Runtime Web WASM), Web Crypto API (AES-GCM), IndexedDB |
| **Backend**            | Node.js 22+, NestJS 11, Express, TypeScript, Zod 4, Sharp, Swagger (OpenAPI 3)                                           |
| **Database & Storage** | Supabase (PostgreSQL, `pgvector` HNSW, Private Storage, RLS), PGlite (로컬 통합 테스트)                                  |
| **AI · OCR · RAG**     | NAVER CLOVA OCR, Google Gemini, `gemini-embedding-001` (768-dim)                                                         |
| **Infra & CI/CD**      | Vercel (Frontend), Railway (API/Worker Docker), GitHub Actions (CI & Release Verification), npm workspaces               |

---

## 6. 저장소 구조

```text
ongi-sever/
├── apps/
│   ├── api/                 # NestJS 11 백엔드 API + 비동기 OCR·AI Worker
│   │   ├── src/modules/ai/          # 하이브리드 OCR, 3종 분석기, pgvector RAG, AiGateway
│   │   ├── src/modules/dashboard/   # 공유 MVP 업무 명령·스냅샷·도메인 규칙·접근 차단기
│   │   ├── src/platform/            # 환경설정, HTTP 보안, 헬스체크, Swagger 공통 기반
│   │   └── test/                    # API·OCR·분석·RAG·MVP 동시성 통합 테스트
│   └── dashboard/           # React 19 + Vite 프론트엔드
│       ├── src/app/                 # 라우터, 직원 네비게이션, 전역 스타일
│       ├── src/features/            # volunteer, postman, incoming-letters, meetings, reply-review, prototype
│       ├── src/shared/              # camera(온디바이스 ML), storage(AES-GCM IndexedDB), api, ui
│       └── test/                    # 카메라·상태·브라우저 E2E 테스트
├── packages/
│   └── contracts/           # 프론트·백엔드 공유 타입 (@ongi/contracts, OpenAPI 자동 생성)
├── supabase/
│   └── migrations/          # PostgreSQL · Storage · pgvector 마이그레이션 SQL (9개)
├── deployment/              # 공개/서버 환경변수 계약(env-contract.json) 및 릴리스 설정
├── scripts/                 # 빌드, 개발 실행, AST 경계 검사, OpenAPI/문서 동기화, RAG 적재/평가
├── docs/                    # 아키텍처, API, MVP, 배포, 기능 명세, 변경 이력 (docs/README.md)
├── .github/                 # CI/배포 검증 워크플로우, PR·이슈 템플릿
└── LICENSE                  # MIT License
```

---

## 7. 코드 설치 및 실행 방법

> **보안 주의**: 실제 API 키, Supabase 서비스 키, DB 비밀번호, 개인정보가 포함된 `.env` 및 로컬 비공개 데이터(`data/rag/`, `evaluation/private/`)는 `.gitignore`로 차단되어 있으며 절대 Git에 커밋하지 않습니다.

### 사전 요구사항

- **Node.js `>= 22.12.0`** 및 npm

### Step 1. 저장소 클론 및 의존성 설치

```bash
git clone https://github.com/hoooooojjjj/ongi-sever.git
cd ongi-sever
npm ci
```

### Step 2. 실행 모드에 따른 환경 설정 및 실행

#### 옵션 A. 외부 키 없이 화면 · 전체 업무 흐름 체험 (Mock 모드)

Supabase나 외부 AI 키 없이 브라우저 합성 데이터로 봉사자 → 직원 → 우체부 → 직원 흐름을 바로 확인할 수 있습니다.

```bash
node scripts/dev.mjs dashboard
```

#### 옵션 B. 실제 DB · OCR · AI 연동 실행 (공유 MVP 모드)

1. 환경변수 예시 파일을 복사해 루트 `.env`를 생성하고 본인 프로젝트의 Supabase·CLOVA·Gemini 키를 입력합니다.
   ```bash
   cp .env.example .env
   ```
2. Supabase 프로젝트에 `supabase/migrations/`의 SQL 파일을 날짜 순으로 적용하고 비공개 버킷(`ocr-private`, `service-private`)을 생성합니다. _(상세 절차: [docs/MVP_BACKEND.md](docs/MVP_BACKEND.md))_
3. (선택) RAG 검색을 활성화(`RISK_RAG_ENABLED=true`)하는 경우, `apps/api/src/modules/ai/rag/rag.types.ts`의 `riskKnowledgeSeedListSchema` 형식에 맞는 로컬 비공개 JSON 시드 파일을 준비한 뒤 적재합니다.
   ```bash
   npm run rag:seed -- path/to/your-private-seed.json
   ```
4. 프론트엔드(`5173`)와 백엔드(`3000`)를 실행합니다. _(배포 서버 Worker와의 충돌 방지를 위해 기본 `npm run dev`는 로컬 Worker를 꺼두며, 로컬 Worker까지 실행하려면 `dev:mvp:worker`를 사용합니다.)_
   ```bash
   npm run dev              # 공유 MVP 모드 (로컬 Worker 비활성화)
   # 또는
   npm run dev:mvp:worker   # 공유 MVP 모드 + 로컬 OCR/AI Worker 활성화
   ```

### Step 3. 로컬 접속 경로

- 직원 대시보드: `http://localhost:5173/dashboard/`
- 자원봉사자 모바일 화면: `http://localhost:5173/dashboard/upload/`
- 온기우체부 모바일 화면: `http://localhost:5173/dashboard/postman/`
- Swagger API 문서 (전체 서버 실행 시): `http://localhost:3000/docs`

### Step 4. 테스트 및 통합 검증

```bash
npm test             # API · Dashboard · 도구 단위/통합 테스트 (외부 유료 AI 호출 없음)
npm run finish       # OpenAPI·문서·타입 동기화 + 경계·타입·테스트·빌드·포맷 전체 검증
npm run build && npm start   # 프로덕션 통합 빌드 및 단일 NestJS 서버 실행
```

---

## 8. 확장 방향 (Roadmap)

실제 운영 전환 시 처리 속도뿐만 아니라 안전성과 사용자 경험을 함께 검증하며 3단계로 확장하는 구조를 설계했습니다.

| 단계                                | 목표                               | 주요 추진 내용                                                                                                              |
| ----------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **STEP 01. 현장 적용 및 시범 운영** | 실사용 환경 효과·안전성 검증       | 직원·수거 봉사자·우체부 확대 테스트, 실기기(iOS/Android) 촬영 품질 보정, 촬영·분류·검수 UX 개선                             |
| **STEP 02. AI · RAG 신뢰성 고도화** | 오탐/미탐 최소화 및 예외 처리 강화 | 직원 확정 누적 사례(`staff_confirmed_case`) 기반 RAG 고도화, 고위험군 누락·답장 검수 오류 분석, 판독 불가 예외 처리 개선    |
| **STEP 03. 지속 가능한 운영 체계**  | 보안·권한 및 확장성 확보           | 실제 직원 인증·역할 권한(RBAC) 도입, 개인정보 접근통제·보관/파기 정책 확정, Worker 프로세스 분리 및 API 비용 관리 체계 구축 |

### 후속 검증 지표 (제안)

- **처리 효율**: 건당 분류·검수 소요 시간, 월 처리량 (기존 방식 vs AI 보조 방식 비교)
- **검수 품질 · 안전**: 고위험군 누락률, 직원 확정 판정 일치도 및 오류 사례 분석
- **사연자 경험**: 편지 발송부터 답장 수령까지의 전체 대기 시간 분포
- **운영 지속성**: 촬영·업로드 추가 시간을 포함한 순업무 시간 절감 및 월 API 운영 비용

---

## 9. 팀 소개 및 협력 · 멘토링

### 팀 온기종기 (`2026년도 2학기 창의연구실습 · Tech for Impact`)

| 이름       | 역할            | 담당 업무                                              |
| ---------- | --------------- | ------------------------------------------------------ |
| **유호준** | 개발 · 팀장     | 프로젝트 총괄, 시스템 아키텍처·백엔드/AI·대시보드 개발 |
| **박인하** | 개발 · 연락담당 | 서비스 개발 및 대외·기관 커뮤니케이션                  |
| **권수민** | 기획 · 회계     | 서비스 기획, 요구사항 정의 및 프로젝트 예산·회계 관리  |
| **이현서** | 기획 · 서기     | 서비스 기획, 사용자 조사·문서화 및 회의록 관리         |
| **최민서** | 디자인 · 서기   | UI/UX 디자인(Figma), 사용자 플로우 설계 및 회의록 관리 |

### 협력기관 · 참여 펠로우 · 멘토

| 구분              | 소속 · 이름                                             |
| ----------------- | ------------------------------------------------------- |
| **협력기관**      | **사단법인 온기**                                       |
| **참여 펠로우**   | **조현식 대표님** (사단법인 온기)                       |
| **멘토 (개발)**   | **주형진 멘토님** (카카오 쇼핑서비스FE개발팀 FE 개발자) |
| **멘토 (디자인)** | **염수연 멘토님** (카카오 AI디자인팀 프로덕트 디자이너) |

---

## 10. 저작권, 라이선스 및 출처 명시

### 프로젝트 라이선스

본 프로젝트의 소스 코드는 [MIT License](LICENSE)를 따릅니다.

### 주요 오픈소스 라이브러리 라이선스

| 라이브러리                         | 용도                                                                  | 라이선스     |
| ---------------------------------- | --------------------------------------------------------------------- | ------------ |
| React / Vite                       | 프론트엔드 UI 및 빌드                                                 | MIT          |
| NestJS / Express / Swagger / Zod   | 백엔드 API · 검증 · 문서화                                            | MIT          |
| `@supabase/supabase-js`            | DB · Storage · pgvector 클라이언트                                    | MIT          |
| `scanic` / `scanic-ml`             | 온디바이스 ML 문서 모서리 검출 (DocCornerNet + ONNX Runtime Web WASM) | MIT          |
| Sharp / PGlite / RxJS / TypeScript | 이미지 전처리 · 테스트용 PostgreSQL · 언어                            | Apache-2.0   |
| dotenv                             | 환경변수 로딩                                                         | BSD-2-Clause |

### 폰트 · 아이콘 · 이미지 출처

- **폰트**:
  - `Noto Sans KR` — Google Fonts (SIL Open Font License 1.1)
  - `Nanum Pen Script` (나눔손글씨 펜) — NAVER / Google Fonts (SIL Open Font License 1.1)
- **아이콘 및 UI 그래픽**:
  - 대시보드·모바일 웹 커스텀 아이콘 (`apps/dashboard/src/assets/icons/figma-*.svg`): 팀 온기종기 자체 Figma 디자인 제작
  - 메뉴 기본 아이콘 (`groups.svg`, `mailbox.svg`, `mark_as_unread.svg`): Google Material Symbols (Apache-2.0)

---

## 추가 문서

전체 기술 문서는 [문서 안내 (docs/README.md)](docs/README.md)에서 확인할 수 있습니다.

- [처음 시작하기 & 문제 해결](docs/START_HERE.md) · [아키텍처 및 경계](docs/ARCHITECTURE.md)
- [기능별 현재 상태](docs/generated/FEATURES.md) · [API 경로 목록](docs/generated/API_ROUTES.md)
- [공유 MVP 설계·운영](docs/MVP_BACKEND.md) · [Vercel · Railway · Supabase 배포 가이드](docs/DEPLOYMENT.md)
