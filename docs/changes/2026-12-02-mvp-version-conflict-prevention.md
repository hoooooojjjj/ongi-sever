# `MVP_VERSION_CONFLICT` 충돌 도배 방지 및 로컬 개발 워커 분리

## 달라지는 점

- **로컬 개발(`npm run dev` / `npm run dev:mvp`) 기본 워커 비활성화**: 공유 Supabase DB를 사용하는 환경에서 로컬 개발 서버가 배포 서버 워커와 같은 작업을 두고 경쟁하지 않도록 기본 `WORKER_ENABLED=false`로 실행합니다. DB 읽기·쓰기·업로드는 기존과 동일하게 동작하며, 로컬에서 워커 로직을 직접 테스트할 때는 `npm run dev:mvp:worker`를 사용합니다.
- **빈 쓰기 커밋 생략**: `MvpService.transaction()`에서 실제 수정(`u.writes`)이 없으면 `service_commit`을 호출하지 않습니다.
- **워커 충돌 시 백오프 + 지터 및 중복 분석 선점 방지**: `MvpWorker.tick()`에서 이미 실행 중(`running`)인 비-OCR 분석이 있으면 대기 중인 다른 분석 작업 선점을 건너뛰고, `ConflictException` 발생 시 2초 즉시 재시도 대신 지터가 포함된 백오프로 전환해 오류 도배를 막습니다.
- **스냅샷 만료 처리 직렬화**: `MvpService.snapshot()`의 `expireStaleClaims`를 동시 요청 간 하나로 합치고 충돌 시 재조회하도록 보강했습니다.

## 변경 이유·영향 영역

- 배포 서버와 로컬 `npm run dev`가 같은 Supabase DB에 `WORKER_ENABLED=true`로 동시 접속하거나 요청이 겹칠 때 `service_commit`에서 `MVP_VERSION_CONFLICT (40001)` 로그가 2초마다 반복 발생하던 문제를 해소하기 위함입니다.
- 영향 파일:
  - `apps/api/src/modules/dashboard/mvp/service.ts`
  - `apps/api/src/modules/dashboard/mvp/worker.ts`
  - `apps/api/test/mvp.test.ts`
  - `scripts/dev.mjs`
  - `package.json`
  - `docs/features/mvp-backend.md`

## 검증

- `apps/api/test/mvp.test.ts`에 빈 쓰기 커밋 생략, 실행 중 분석 존재 시 대기 분석 스킵, 충돌 시 백오프 반환(`false`), 동시 `snapshot()` 만료 처리 합치기 회귀 테스트를 추가했습니다.
- `npm run finish`(문서·공유 타입 동기화, 설정·아키텍처·타입·전체 테스트·빌드·문서·포맷 검사)를 로컬에서 실행해 검증했습니다(합성·로컬 기준, 원격 DB 마이그레이션·배포·실제 외부 AI 호출 미실시).

## 미완료·후속 작업

- 원격 push·PR·배포는 사용자 확인 후 진행합니다.
- 다중 배포 인스턴스(replica 2개 이상)가 필요해지면 `OcrWorker`와 동일하게 `service_runs` 선점을 `FOR UPDATE SKIP LOCKED` 기반 DB RPC로 전환하는 마이그레이션을 후속으로 검토합니다.
