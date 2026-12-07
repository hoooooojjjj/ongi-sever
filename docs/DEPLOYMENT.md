# 배포·수정·복구 가이드

최초 작업은 [내일 할 일](DEPLOYMENT_TOMORROW.md), 값 입력은 [환경변수 표](DEPLOYMENT_ENV.md)를 순서대로 따릅니다. 초기 구성은 Vercel 한 프로젝트·Railway 한 API/Worker 서비스·Supabase 한 공유 프로젝트입니다.

## 배포 흐름

화면 → Railway HTTPS API → Supabase DB/Private Storage로 연결됩니다. CLOVA·Gemini 호출은 서버/Worker가 수행합니다. 사진을 Vercel Function으로 중계하지 않습니다. 프론트 서버 키는 없습니다. API 컨테이너는 프론트 소스 없이 빌드되며 로컬 디스크에 업무 자료를 저장하지 않습니다.

Root Directory가 apps/dashboard이면 루트 lockfile·공유 contracts 설치가 어긋날 수 있어 Vercel/Railway 모두 저장소 루트를 사용합니다. Vercel에서는 base=/, 로컬/기존 Nest 통합 빌드에서는 base=/dashboard/를 유지합니다. /upload와 /postman은 역할 화면으로 이동하며 SPA 경로의 새로고침을 지원합니다. /v1 경로를 HTML로 rewrite하지 않습니다.

Vercel의 `trailingSlash: false`를 명시해 `/dashboard/`, `/dashboard/upload/`, `/dashboard/postman/`를 끝 슬래시 없는 경로로 정규화합니다. 역할 리다이렉트도 슬래시 없는 경로로 보냅니다. 앱의 해시 경로는 유지하며 새로고침 시 `/dashboard`와 하위 역할 경로는 `/index.html`로 rewrite합니다. 변경 배포 후 슬래시 포함 URL과 편지 상세 해시 URL의 새로고침을 실제 배포에서 확인하세요. 로컬 Vite 동작만으로 Vercel Edge 경로 처리를 검증할 수는 없습니다.

## 평소 기능 수정과 자동 배포

1. 기능 브랜치에서 수정하고 관련 기능 문서·변경 기록을 갱신합니다.
2. `npm run finish` 후 PR을 엽니다. 팀원은 Vercel Preview(Mock)에서 화면을 확인합니다. Preview는 공유 DB·유료 AI와 자동 연결하지 않습니다.
3. 담당자가 API·DB·env 변경과 검증 결과를 검토하고 `main`에 병합합니다.
4. `main` push 하나로 Railway는 API/Worker를, Vercel은 화면을 각각 자동 Production 배포합니다. 별도 Actions 실행은 필요 없습니다.
5. GitHub Actions의 **Verify shared MVP release**는 Railway의 같은 커밋이 `/health/release`와 `/health/ready`를 통과했는지만 자동 확인합니다. 실패하면 API 배포 상태를 확인하고, Vercel 실패는 Vercel Deployment 화면에서 확인합니다.

두 플랫폼은 독립적으로 배포되므로 짧은 시간 동안 새 화면과 이전 API가 함께 보일 수 있습니다. DB/API 변경은 이전 화면도 읽을 수 있는 추가 중심으로 만들고, 화면은 새 필드가 없을 때 안전하게 표시해야 합니다. DB migration은 여전히 별도 적용이며 자동 실행하지 않습니다. 동일 소스를 `railway up`으로 다시 올리면 Railway watch path가 새 배포를 생략해 대기할 수 있으므로 사용하지 않습니다.

## DB 변경

배포 workflow와 서버 시작은 SQL을 적용하지 않습니다. supabase/migrations의 새 파일을 검토하고 별도 적용합니다. 현재 SQL Editor로 적용한 이력이 있으므로 CLI db push를 바로 쓰지 않습니다. 먼저 현재 스키마와 적용 파일을 대조하고, 실제로 적용된 파일만 CLI migration repair로 등록한 뒤 이력 일치를 확인합니다. 이 작업은 DB 담당자가 수행합니다. 이미 적용한 SQL 재실행이나 reset은 하지 않습니다.

휴지통 6개월 보관 기능을 포함한 API를 배포할 때는 `202611300001_discard_retention.sql` 다음 `202612010001_discard_six_month_retention.sql`을 순서대로 검토·적용해야 합니다. Worker가 켜져 있으면 기한이 지난 직원 확정 폐기 편지의 이미지와 관련 DB 자료를 삭제합니다. 적용 전 백업·보관 정책과 테스트 DB 결과를 확인합니다.

익명 우체부 화면을 배포하려면 `202612070001_anonymous_postman.sql`을 검토·적용하고 새 API 코드를 먼저 배포합니다. 이 마이그레이션이 없으면 신규 브라우저의 익명 우체부가 편지를 선택할 때 DB 외래 키 오류가 납니다. 시연 식별자는 인증이 아니며 기존 시연 계정 자료는 유지됩니다.

공유 DB는 이전 버전도 읽을 수 있도록 컬럼/테이블 추가 중심으로 변경합니다. 삭제·이름 변경은 데이터 이행과 호환 배포 후 별도 진행합니다. 코드 롤백이 데이터 롤백을 의미하지 않습니다. 실제 업무 데이터 백업과 복구 방법은 Supabase 프로젝트의 설정/사용 요금제에서 확인해야 하며 코드 배포만으로 보장하지 않습니다.

## 상태·장애 확인

| 증상                       | 확인 순서                                                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 화면에서 API 연결 실패     | Vercel Production API origin → Railway ready → 정확한 CORS origin → 브라우저 Network. 서버 키를 화면에 넣어 해결하지 않습니다. |
| 사진 등록 실패             | JPEG/PNG·크기 제한 → service-private Private 여부 → 서버 Storage 권한 → 해당 요청 오류 코드                                    |
| 분석이 멈춤                | WORKER_ENABLED, 세 temporary 모드, 모델/키 형식 → Railway Logs → 실행 상태/lease. 실패 재시도는 명시적으로 합니다.             |
| 서버 ready 실패            | 기존 OCR/분석 테이블·버킷 + 업무 테이블·새 readiness SQL·service-private. maintenance=true이면 정리 절차 상태 확인             |
| 화면이 Mock으로 보임       | Production VITE_DASHBOARD_MODE=api, 새 빌드 여부, 기존 탭의 ?backend=mock 설정. ?backend=api로 확인                            |
| env를 바꿨는데 그대로      | Vercel은 재빌드, Railway는 Apply/재배포. 기존 키 값을 로그에 출력하지 않습니다.                                                |
| 배포가 ready 대기에서 실패 | 해당 SHA의 /health/release와 /health/ready 확인. 이전 서버가 정상이어도 SHA가 다르면 통과시키지 않습니다.                      |

Railway 배포 healthcheck는 배포 준비 확인입니다. 별도로 외부 모니터에서 /health/ready를 5분 간격으로 확인하고 실패 알림 수신자를 서비스 담당자로 지정합니다. 알림 설정과 실제 수신 테스트는 계정 연결 후 진행합니다. 편지 원문·분석 결과·서버 키는 로그/알림에 넣지 않습니다.

## 되돌리기

- 프론트: Vercel Deployments에서 이전 정상 배포를 운영으로 Promote합니다. 환경변수와 API 호환성을 확인합니다.
- 백엔드: Railway Deployments에서 이전 정상 배포의 Rollback을 사용합니다. 코드뿐 아니라 변수도 복원될 수 있어 모델·키·CORS 상태를 확인합니다. 플랫폼 보관 기간 밖의 버전은 재배포가 필요할 수 있습니다.
- 정상 확인: /health/release, /health/ready, 사진 조회와 기존 편지 조회. DB 자료를 삭제해 코드 오류를 해결하지 않습니다.
- 편지/사진 정리는 업무 정리 명령의 미리보기·확인 절차를 별도로 사용합니다. 장애 복구에 자동 실행하지 않습니다.

## 현재 범위와 확장

첫 구성은 인증 없는 소규모 공유 환경 하나입니다. 로컬 합성·브라우저·빌드 검증과 실제 클라우드·기기·AI 검증을 구분합니다. 첫 클라우드 배포와 실기기 확인은 아직 하지 않았습니다.

현재 API+Worker는 같은 인스턴스입니다. 처리량이 늘면 Worker 진입점을 별도로 두고 API 프로세스에서는 작업 루프를 끕니다. DB 큐·문서 ID·결과 버전은 유지합니다. 그 후 역할별 별도 앱, 화면별 조회 캐시, 별도 테스트 DB/서비스를 필요에 따라 추가합니다. 지금 다중 인스턴스 성능이나 인증이 완성됐다고 표시하지 않습니다.

공식 참고: [Vercel Vite](https://vercel.com/docs/frameworks/frontend/vite), [Railway Docker](https://docs.railway.com/builds/dockerfiles), [Railway rollback](https://docs.railway.com/deployments/deployment-actions), [Supabase environments](https://supabase.com/docs/guides/deployment/managing-environments).

Railway 설정 파일은 절전 비활성화·싱가포르·인스턴스 1개·종료 대기 180초를 지정합니다. 설정 파일 값과 UI가 다르면 저장소 설정이 우선할 수 있으므로 Deploy 설정에서 반영 여부를 확인합니다. 이 종료 대기는 작업 영속성/lease를 대체하지 않습니다.

## 카메라 ML 정적 자산 (2026-12-01)

`npm ci`로 고정된 `scanic-ml@0.2.0`을 설치하고 Vite 빌드가 `assets/camera-ml/`에 모델·WASM·로더를 포함합니다. `publicDir`는 계속 비활성화합니다. `/` 및 `/dashboard/` 두 base에서 같은 출처로 로딩하며 `.wasm`은 `application/wasm`, `.mjs`는 JavaScript MIME으로 제공해야 합니다. 모델 URL을 SPA HTML로 바꾸지 않습니다. 추가 환경변수·API origin·DB 마이그레이션은 없으며 `deployment/env-contract.json`의 공개·비밀 경계는 그대로입니다. COOP/COEP를 추가하지 않고 단일 스레드 Worker를 사용합니다. 모델·사진을 외부 CDN으로 보내지 않습니다.

사용자가 이미 가진 Mock 자료는 암호화 IndexedDB로 이전하므로 검증 시 기존 버전 탭을 닫습니다. 이전 실패·충돌 시 기존 값을 보존합니다. 브라우저 자료는 출처별로 분리되며 HTTPS 주소 변경은 자동 자료 이전이 아닙니다. 실물 모바일 촬영 확인 및 실제 배포는 별도입니다.
