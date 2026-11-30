# 내일 할 일 — 최초 배포 체크리스트

코드·설정·자동 검사·수동 배포 workflow는 로컬에 준비했습니다. **원격 push·계정 연결·DB 적용·실제 배포는 아직 하지 않았습니다.** 기존 codex/mvp-backend와 이번 codex/deployment-foundation이 main에 포함돼야 아래 설정을 사용할 수 있습니다.

## 1. 코드 검토 후 GitHub에 반영

- 현재 브랜치 `codex/deployment-foundation`은 MVP 구현 위에 쌓여 있습니다. MVP까지 포함한 차이를 검토한 뒤 원격 push → PR → main 병합합니다. 아직 원격에 없는 MVP를 빠뜨리지 않습니다.
- GitHub Actions의 Verify가 통과했는지 확인합니다. 이 단계는 배포/DB 변경을 실행하지 않습니다.

## 2. Supabase 확인

- 기존 프로젝트의 테이블과 두 Private 버킷 `ocr-private`, `service-private`을 확인합니다.
- `202611180001_service_mvp.sql`은 이미 적용했다면 다시 실행하지 않습니다.
- 기존 배포 준비 단계에서는 `supabase/migrations/202611180002_deployment_readiness.sql`을 한 번 적용했습니다. 현재 코드의 MVP API에는 추가로 `202611300001_discard_retention.sql`과 `202612010001_discard_six_month_retention.sql`이 순서대로 필요합니다. 적용 전 [최신 MVP 설정 절차](MVP_BACKEND.md)와 현재 DB 이력을 대조합니다. 이 작업은 원격 SQL을 자동 실행하지 않습니다.
- 성공 확인: SQL Editor에서 `select public.service_deployment_ready();`가 true. 점검 함수는 AI를 호출하지 않습니다.

## 3. Vercel 프로젝트 하나 만들기

- Add New → Project → 해당 GitHub 저장소 선택. 팀과 프로젝트 이름은 팀이 함께 접근 가능한 것으로 선택합니다.
- **Root Directory는 저장소 루트**, Node 22, Install `npm ci`, Build `npm run build --workspace @ongi/dashboard`, Output `apps/dashboard/dist`. 저장소의 vercel.json이 기준입니다.
- Settings → Domains에서 기본 서비스 주소를 확인합니다. 이 주소의 origin을 다음 Railway CORS에 넣습니다.
- Production 환경에는 [환경변수 표](DEPLOYMENT_ENV.md)의 public 3개를 넣습니다. API URL은 Railway 생성 후 채웁니다. Preview는 mock, API 주소는 빈 값, base는 /로 설정합니다.
- GitHub `main` 커밋은 자동 배포됩니다. 다만 `apps/dashboard`, `packages/contracts`, 의존성 파일 또는 `vercel.json`이 바뀌지 않은 API 전용 커밋은 Vercel 빌드를 건너뜁니다. feature PR 미리보기도 같은 규칙을 따릅니다.

## 4. Railway 프로젝트와 API 서비스 만들기

- New Project → Empty Project → 서비스 추가 후 저장소 연결. 저장소 루트를 빌드 context로 사용하고 Dockerfile은 `Dockerfile.api`를 선택합니다.
- [환경변수 표](DEPLOYMENT_ENV.md)의 server 값을 Variables에 입력합니다. 로컬에서 쓰던 키를 복사하되 프론트에 넣지 않습니다.
- 배포 리전 Singapore, Replica 1, Serverless/App Sleeping 끄기. Healthcheck `/health/ready`. 데이터 Volume은 필요 없습니다.
- 최초 서버 배포 후 Settings → Networking → Generate Domain으로 HTTPS API 주소를 만듭니다. 도메인의 target port는 실행 중 PORT와 맞춥니다. 고정이 필요하면 PORT=3000과 target port 3000을 함께 설정합니다.
- CORS_ALLOWED_ORIGINS에는 Vercel 서비스 origin을 정확하게 넣습니다. URL 끝 /와 경로는 제외합니다.
- GitHub `main`의 API 관련 변경은 Railway가 자동 배포합니다. Railway의 watch path 밖인 대시보드 전용 변경은 Railway 빌드를 건너뜁니다. 처음 Variables/DB 준비 전 빌드가 실행돼 실패했다면 준비 후 다시 배포합니다.
- 성공 확인: `/health/live`는 ok, `/health/ready`는 ready. 오류면 Railway Logs에서 오류 코드와 변수 이름만 확인합니다.

## 5. 주소·배포 토큰 연결

- Railway의 API 주소를 Vercel Production `VITE_API_BASE_URL`에 입력합니다.
- GitHub Settings → Environments에서 `shared-mvp`를 만들고 환경변수 표의 Secrets 2개와 Variables를 넣습니다.
- 토큰·서비스 ID를 채팅이나 코드에 붙여넣지 않습니다. 조직이 Actions/배포 접근을 제한한다면 저장소와 프로젝트 접근 권한을 허용합니다.

## 6. 최초 수동 배포와 휴대폰 테스트

- `main` push 후 Railway와 Vercel의 Deployment 화면에서 각각 자동 배포가 시작됐는지 확인합니다. GitHub Actions의 **Verify shared MVP release**는 Railway가 같은 커밋으로 준비됐는지 자동 확인합니다.
- 서버의 **해당 커밋**이 ready가 된 후 화면이 배포됩니다. 실패 시 후속 화면 배포는 멈춥니다. 완료 링크와 커밋은 작업 Summary에서 확인합니다.
- 봉사자: `https://서비스주소/upload`
- 우체부: `https://서비스주소/postman`
- 직원: `https://서비스주소/dashboard/`
- 휴대폰에서 링크를 직접 열고 사진 두 장/텍스트 입력 → 직원 분류 → 우체부 선택·답장 → 직원 검수까지 확인합니다. 사진·AI 분석은 실제 외부 API를 호출합니다.

인증 없는 공유 MVP입니다. 역할별 주소는 접근 권한 분리가 아닙니다. 공개 범위를 확대하기 전 인증 작업은 별도로 진행합니다.

배포가 끝나면 같은 Supabase DB에 연결한 로컬 Worker는 종료하거나 WORKER_ENABLED=false로 실행하세요. 평소 화면 개발은 기본 Mock 모드를 사용합니다. 공유 DB에 서로 다른 코드 버전의 작업 실행기가 함께 동작하지 않도록 합니다.
