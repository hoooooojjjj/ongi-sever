<!-- feature: {"id":"platform","title":"실행·문서·협업 기반","owner":"공동","status":"검증됨","paths":["apps/api/src/platform/","apps/api/src/app.ts","apps/api/src/main.ts","packages/contracts/","scripts/","package.json","Dockerfile","Dockerfile.api","deployment/",".dockerignore","supabase/migrations/"]} -->

# 실행·문서·협업 기반

## 목적

한 저장소의 실행·문서·공유 계약·협업을 관리합니다.

## 현재 가능한 것

npm workspaces, 기존 루트 환경파일 로딩, 한 서버 빌드, API 문서·타입·기능 목록 생성, 변경 문서 검사와 CI를 제공합니다.

## 아직 안 되는 것

원격 GitHub 보호 설정·실제 배포·운영 부하 검증은 하지 않았습니다. 자동 검사는 설명의 사실 여부를 보장하지 않습니다.

## 관련 코드·API

- `apps/api/src/platform/`
- `apps/api/src/app.ts`
- `apps/api/src/main.ts`
- `packages/contracts/`
- `scripts/`
- `package.json`
- `Dockerfile`
- `.dockerignore`
- `supabase/migrations/`

## 검증 방법

Node 22.23.4에서 타입·52개 테스트·운영 빌드와 문서/경계 검사를 확인했습니다. npm run finish로 재검증합니다. CI에는 Docker 빌드를 추가했지만 로컬 Docker와 원격 CI 실행은 미실시입니다.

## 다음 작업

PR CI 실행과 필수 검사 설정을 확인하고 실제 배포 환경의 자원·재시작·권한을 검증합니다.

임시 필요성 분석용 opt-in 모드와 별도 모델 설정을 검증합니다.

RISK_MODE는 기본 disabled이며 temporary일 때 Gemini 키를 검증합니다.

REWRITE_MODE opt-in과 공유 슬롯·본문/모델 한도를 검증합니다.

## 2026-11-18 공유 MVP 연결

명시적 MVP 모드의 실제 서버 연결을 추가했습니다. 기존 Mock/AI 테스트 계약과 구분하며 [업무 서버 기능](mvp-backend.md)과 [설정·보관·제한](../MVP_BACKEND.md)을 참고하세요. 원격 DB 적용과 외부 호출은 별도 검증입니다.

## 분리 배포 준비

Vercel·Railway·Supabase 공유 환경용 설정과 문서·검사 코드를 제공합니다. Railway와 Vercel은 연결된 GitHub `main`을 각각 직접 배포합니다. Railway는 API 관련 watch path만, Vercel은 대시보드·공유 계약·의존성 관련 변경만 빌드하므로 서로 무관한 변경으로 재배포하지 않습니다. 수동 workflow는 동일 소스를 CLI로 재업로드하지 않고 준비 상태만 확인합니다. 실제 클라우드/실기기 확인은 별도 범위입니다. [최초 설정](../DEPLOYMENT_TOMORROW.md)과 [수정·복구](../DEPLOYMENT.md)를 참고하세요. 기존 로컬/Mock 실행도 유지합니다.

## 2026-11-26 Windows 검사 호환

로컬 안내 생성기는 CRLF 기능 메타데이터도 제거하고, 전체 빌드 스크립트는 npm이 제공한 CLI 경로로 자식 빌드를 실행합니다. 포맷 검사는 저장소 전체에 동일하게 적용하면서 운영체제별 줄바꿈을 허용합니다. Windows에서 `npm run finish`의 타입 검사·204개 테스트·API/대시보드 빌드·문서·포맷 검사가 통과했습니다. 운영 배포와 실제 외부 OCR/AI 호출은 검증 범위가 아닙니다. 다음 작업은 PR CI 환경에서도 같은 검사 결과를 확인하는 것입니다.

## 2026-11-30 기본 개발 실행(`npm run dev`)을 MVP 모드로 전환

`package.json`의 기본 `npm run dev`가 공유 MVP 모드(`node scripts/dev.mjs mvp`)를 바로 실행하도록 변경하고, 사용하지 않는 `dev:dashboard` 스크립트를 제거했습니다. API 단독 실행은 `npm run dev:api`, 기존 `npm run dev:mvp` 별칭도 유지합니다. `npm run finish`로 타입·테스트·빌드·문서·포맷 검사를 확인했습니다.
