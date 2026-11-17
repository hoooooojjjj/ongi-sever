# Vercel·Railway 분리 배포 준비와 문서 정비

## 달라지는 점과 이유

휴대폰 역할별 링크를 유지하면서 프론트와 상시 API/Worker를 별도로 배포할 수 있도록 공개 API origin·정확한 CORS·환경별 Vite base·Vercel SPA 설정·API 전용 Docker·Railway 준비 확인을 추가했습니다. 기존 로컬 프록시와 통합 빌드도 유지합니다. /health/ready는 MVP 활성 시 업무 스키마/RPC/비공개 버킷까지 확인하고 /health/release는 공개 SHA만 제공합니다.

GitHub 수동 배포는 검증한 main 커밋을 서버→정확한 SHA 준비 확인→화면 순서로 배포하도록 준비했습니다. 화면만 배포할 때는 서버/공유 변경 포함 여부를 검사합니다. DB는 자동 변경하지 않습니다. 모델과 판정 기준은 변경하지 않습니다.

## 문서 점검

SERVER_GUIDE와 START_HERE의 오래된 미구현/차단 설명을 현재 실행 모드에 맞게 고쳤습니다. 최신 MVP 안내와 공식 분석기 미등록 경로를 구분합니다. 최초 설정·환경변수·평소 수정·복구를 구분하고 계정/키 입력이 필요한 일을 체크리스트로 남겼습니다. public/env contract와 예시/문서 누락은 자동 검사합니다.

## 검증 및 미실시

최종 검사 결과는 작업 종료 시 기록합니다. 원격 push·계정 연결·DB 적용·배포·유료 AI 호출은 하지 않습니다. 로컬 Docker 엔진이 없어 실제 이미지 실행은 미실시이며 CI에서 두 Dockerfile 빌드를 검사하도록 준비했습니다. 실제 클라우드/실기기 확인과 외부 모니터 알림 수신은 계정 연결 후 수행합니다.

## 최종 로컬 검증

- Node 22.23.4에서 npm run finish 통과. 기존 163개 + 배포 회귀 5개 = 자동 테스트 168개 통과.
- 서로 다른 프론트/API origin을 사용하는 격리 브라우저에서 접수→분석→분류→선택→답장→검수와 multipart 두 장 사진 흐름 통과. 휴대폰 역할 화면에서 직원용 역할 전환 숨김도 확인했습니다. 저장소/AI는 합성 대역입니다.
- Vercel용 base=/·API origin 설정으로 별도 임시 폴더에 생산 빌드하고 /assets 경로와 공개 API 주소 반영을 확인했습니다. 기존 로컬용 빌드 결과는 유지했습니다.
- 공식 Vercel/Railway JSON 스키마의 설정 키와 고정 Railway CLI 도움말을 확인했습니다. 워크플로 YAML 파싱·설정/환경변수 문서 일치·타입·영역 경계·문서/공유 타입 최신 상태 검사를 통과했습니다.
- 실제 Docker 엔진, GitHub 배포 workflow, Vercel/Railway 클라우드, Supabase 새 SQL, 외부 모니터 알림과 실기기 Safari/Chrome은 미실시입니다. 최초 계정 설정 후 체크리스트로 확인해야 합니다.

## Railway 동일 소스 재업로드 대기 수정

Railway Git 소스가 이미 `main`을 배포한 경우 `railway up --ci`는 watch path 판정으로 새 배포를 만들지 않으면서 CI를 대기시킬 수 있습니다. 수동 workflow는 동일 스냅샷을 다시 업로드하지 않고 Railway가 GitHub에서 배포한 현재 커밋을 `/health/release`로 확인한 뒤 준비 상태를 확인하도록 바꿨습니다. 실행 중인 Railway가 제공하는 `RAILWAY_GIT_COMMIT_SHA`를 이미지 안의 기본 `development` 표기보다 우선하여 확인 가능한 커밋을 정확히 노출합니다.

## main 자동 배포로 단순화

Railway와 Vercel 모두 연결된 GitHub `main`을 Production으로 자동 배포하도록 기준을 단순화했습니다. 수동 Action은 두 플랫폼에 다시 배포하지 않고 `main` push마다 Railway의 같은 커밋 준비 상태만 확인합니다. Vercel은 자체 Git 배포 결과를 GitHub에 보고합니다. 두 플랫폼이 동시에 독립 배포되므로 DB/API는 이전 화면과의 짧은 혼재를 허용하는 하위 호환 변경으로 유지해야 합니다.
