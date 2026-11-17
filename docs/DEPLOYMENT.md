# 배포·수정·복구 가이드

최초 작업은 [내일 할 일](DEPLOYMENT_TOMORROW.md), 값 입력은 [환경변수 표](DEPLOYMENT_ENV.md)를 순서대로 따릅니다. 초기 구성은 Vercel 한 프로젝트·Railway 한 API/Worker 서비스·Supabase 한 공유 프로젝트입니다.

## 배포 흐름

화면 → Railway HTTPS API → Supabase DB/Private Storage로 연결됩니다. CLOVA·Gemini 호출은 서버/Worker가 수행합니다. 사진을 Vercel Function으로 중계하지 않습니다. 프론트 서버 키는 없습니다. API 컨테이너는 프론트 소스 없이 빌드되며 로컬 디스크에 업무 자료를 저장하지 않습니다.

Root Directory가 apps/dashboard이면 루트 lockfile·공유 contracts 설치가 어긋날 수 있어 Vercel/Railway 모두 저장소 루트를 사용합니다. Vercel에서는 base=/, 로컬/기존 Nest 통합 빌드에서는 base=/dashboard/를 유지합니다. /upload와 /postman은 역할 화면으로 이동하며 SPA 경로의 새로고침을 지원합니다. /v1 경로를 HTML로 rewrite하지 않습니다.

## 평소 기능 수정

1. 기능 브랜치에서 수정하고 관련 기능 문서·변경 기록을 갱신합니다.
2. npm run finish 후 PR을 엽니다. 팀원은 Vercel Preview(Mock)에서 화면을 확인합니다. Preview는 공유 DB·유료 AI와 자동 연결하지 않습니다.
3. 담당자가 API·DB·env 변경과 검증 결과를 검토하고 main에 병합합니다.
4. Actions → Deploy shared MVP → Run workflow에서 main 또는 main에 포함된 커밋을 선택합니다.
5. 서버/공유 코드도 바뀌었으면 full. 화면만 바뀌었으면 frontend를 선택합니다. frontend는 실행 중 서버 이후의 차이가 화면·문서·Vercel 설정뿐인지 검사하고 나머지 변경은 full을 요구합니다.
6. Summary의 배포 주소에서 확인합니다. 같은 공유 환경이므로 배포 시간은 테스트 참여자에게 미리 알립니다.

Railway 서비스는 연결된 GitHub `main`을 직접 배포합니다. 워크플로는 검사·API Docker 빌드 검증 후 Railway의 **같은 커밋**이 `/health/release`와 `/health/ready`를 통과할 때까지 기다리고, 그 뒤에만 Vercel 화면을 운영 배포합니다. 동일 소스를 `railway up`으로 다시 올리면 Railway watch path가 새 배포를 생략해 CI가 대기할 수 있으므로 사용하지 않습니다. 배포 준비 확인은 실제 AI를 호출하지 않습니다. GitHub의 concurrency로 Vercel 승격을 직렬화합니다.

## DB 변경

배포 workflow와 서버 시작은 SQL을 적용하지 않습니다. supabase/migrations의 새 파일을 검토하고 별도 적용합니다. 현재 SQL Editor로 적용한 이력이 있으므로 CLI db push를 바로 쓰지 않습니다. 먼저 현재 스키마와 적용 파일을 대조하고, 실제로 적용된 파일만 CLI migration repair로 등록한 뒤 이력 일치를 확인합니다. 이 작업은 DB 담당자가 수행합니다. 이미 적용한 SQL 재실행이나 reset은 하지 않습니다.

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
