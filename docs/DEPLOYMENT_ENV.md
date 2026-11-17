# 배포 환경변수 — 입력 위치 기준

실제 값·키는 이 문서나 Git에 기록하지 않습니다. 배포 관련 항목의 기준은 `deployment/env-contract.json`이며 `npm run deploy:config:check`가 예시와 문서 누락을 검사합니다.

## Vercel → Settings → Environment Variables

모든 VITE 변수는 공개됩니다. 서버 키는 이곳에 넣지 않습니다. Production/Preview를 구분하고 변경 후 재빌드합니다.

| 이름                  | 입력 기준                                                           |
| --------------------- | ------------------------------------------------------------------- |
| `VITE_DASHBOARD_MODE` | Vercel Production: api; Preview: mock                               |
| `VITE_API_BASE_URL`   | Production: Railway HTTPS origin, no trailing slash; Preview: empty |
| `VITE_APP_BASE_PATH`  | Vercel: /; local/integrated: /dashboard/                            |

## Railway → 서비스 → Variables

서버만 사용하는 값입니다. 값 변경 후 Apply/Deploy가 필요합니다. `.env` 파일을 업로드하지 않습니다. 아래 외 timeout·용량·lease 등은 루트 `.env.example`의 검증된 기본값을 유지합니다. PORT는 Railway가 주입하는 값을 사용하며, 도메인의 target port와 일치시킵니다.

| 이름                        | 입력 기준                                                        |
| --------------------------- | ---------------------------------------------------------------- |
| `NODE_ENV`                  | Railway: production                                              |
| `CORS_ALLOWED_ORIGINS`      | Exact Vercel HTTPS origin(s), comma-separated; no trailing slash |
| `MVP_ENABLED`               | true                                                             |
| `MVP_STORAGE_BUCKET`        | service-private, private                                         |
| `SUPABASE_URL`              | Existing shared project URL                                      |
| `SUPABASE_SERVICE_ROLE_KEY` | SERVER SECRET                                                    |
| `STORAGE_BUCKET`            | ocr-private, private                                             |
| `API_KEYS`                  | SERVER SECRET JSON; stable principal names                       |
| `OCR_PROVIDER`              | clova_gemini                                                     |
| `CLOVA_INVOKE_URL`          | SERVER SECRET full invoke URL                                    |
| `CLOVA_SECRET`              | SERVER SECRET                                                    |
| `GEMINI_API_KEY`            | SERVER SECRET                                                    |
| `GEMINI_MODEL`              | Keep the current tested model                                    |
| `REPLY_NECESSITY_MODE`      | temporary                                                        |
| `RISK_MODE`                 | temporary                                                        |
| `REWRITE_MODE`              | temporary                                                        |
| `WORKER_ENABLED`            | true                                                             |
| `ANALYSIS_WORKER_ENABLED`   | false for MVP; legacy stored analyzers remain unregistered       |

`ANALYSIS_WORKER_ENABLED=false`는 기존 OCR 참조형 저장 분석 Worker만 끕니다. 업무 MVP Worker와 사진 OCR은 WORKER_ENABLED로 계속 실행됩니다. 업무 사진은 service-private에 보존하며 RETENTION_DAYS=7은 기존 임시 OCR 작업의 정책입니다. 기존 모델 이름은 실제 로컬에서 검증한 값을 그대로 입력합니다.

## GitHub → Settings → Environments → shared-mvp

환경을 먼저 만든 뒤 Secrets와 Variables를 구분해서 등록합니다. 공개 식별자에도 실제 값은 이 표에 적지 않습니다.

| 분류     | 이름                     | 얻는 곳                                                                     |
| -------- | ------------------------ | --------------------------------------------------------------------------- |
| Secret   | `RAILWAY_TOKEN`          | Railway Project Settings → Tokens의 해당 환경 프로젝트 토큰                 |
| Secret   | `VERCEL_TOKEN`           | Vercel Account Settings → Tokens의 팀/프로젝트 접근 토큰                    |
| Variable | `RAILWAY_PROJECT_ID`     | 각 플랫폼 Project/Service/Environment Settings의 ID. 표시 이름 대신 ID 사용 |
| Variable | `RAILWAY_SERVICE_ID`     | 각 플랫폼 Project/Service/Environment Settings의 ID. 표시 이름 대신 ID 사용 |
| Variable | `RAILWAY_ENVIRONMENT_ID` | 각 플랫폼 Project/Service/Environment Settings의 ID. 표시 이름 대신 ID 사용 |
| Variable | `API_URL`                | Railway 공개 API의 HTTPS origin. 끝 / 없이 입력                             |
| Variable | `VERCEL_ORG_ID`          | 각 플랫폼 Project/Service/Environment Settings의 ID. 표시 이름 대신 ID 사용 |
| Variable | `VERCEL_PROJECT_ID`      | 각 플랫폼 Project/Service/Environment Settings의 ID. 표시 이름 대신 ID 사용 |

Railway 토큰은 기존 프로젝트·환경을 대상으로 발급합니다. Vercel의 팀/프로젝트 ID가 같은 계정 범위를 가리켜야 합니다. 토큰이 없으면 배포 작업은 시작 전에 중단됩니다. 브라우저에는 어느 토큰도 전달하지 않습니다.

## 로컬 확인

루트 `.env`에 Railway용 설정을 준비했다면 `npm run deploy:check`로 값 노출 없이 형식을 검사합니다. 이 명령은 로컬 파일만 읽고 DB/AI/배포를 호출하지 않습니다. 실제 연결은 배포 후 health/ready에서 확인합니다.
