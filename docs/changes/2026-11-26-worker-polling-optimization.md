# 워커·스냅샷 DB 폴링 1단계 최적화

## 달라지는 점

- **`MvpWorker` 경량 선조회**: `SupabaseMvpStore.hasPendingWork()`가 `service_runs` 기존 인덱스(`service_run_queue`)로 `queued`/`running` 작업 유무를 먼저 확인하고, 유휴 시 13개 테이블 전체를 읽는 `service_snapshot()` 호출을 생략합니다.
- **OCR 대기 중 불필요한 DB 쓰기 제거**: 이미 `ocrJobId`가 발급된 OCR 작업은 `getOcrResult`를 읽기 전용으로 먼저 확인해, 아직 `queued`/`processing`이면 `service_commit()` 없이 다음 틱으로 넘깁니다(불필요한 `letters.revision` 증가 및 `MVP_VERSION_CONFLICT` 방지).
- **워커 유휴 백오프 및 즉시 깨우기**: `MvpWorker`, `OcrWorker`, `AnalysisWorker`가 유휴 상태에서 `POLL_MS`부터 최대 30초까지 백오프하며, 새 작업 등록 시(`intake`/`submitReply`/`retry`, `JobsService.create`, `AnalysisService.create`) 즉시 깨어나 지연 없이 처리합니다.
- **정리 워커 주기 완화**: `Maintenance`의 만료 임시 OCR 정리 주기를 60초에서 5분(300초)으로 조정했습니다.
- **서버 `/snapshot` 동시 읽기 합치기 & 프론트 스마트 폴링**: `MvpService.snapshot()`의 동시 `store.load()` 요청을 하나로 합치고, `api-service.ts`는 처리 중인 항목이 있을 때만 3초, 유휴 상태에서는 15초 간격으로 폴링합니다.

## 변경 이유·영향 영역

- 유휴 상태에서도 2초마다 전체 DB 스냅샷(`service_snapshot`)과 `ocr_claim`이 반복 호출되어 Supabase DB 연결·트래픽 부하가 누적되고, OCR 진행 중 매 2초 커밋으로 `MVP_VERSION_CONFLICT`가 증폭되는 문제를 해소하기 위한 1단계(DB 마이그레이션 불필요) 최적화입니다.
- 영향 파일:
  - `apps/api/src/modules/dashboard/mvp/store.ts`, `service.ts`, `worker.ts`
  - `apps/api/src/modules/ai/jobs/jobs.service.ts`, `jobs.worker.ts`, `maintenance.service.ts`
  - `apps/api/src/modules/ai/analysis/analysis.service.ts`, `analysis.worker.ts`
  - `apps/dashboard/src/features/prototype/api-service.ts`
  - `apps/api/test/mvp.test.ts`

## 검증

- `apps/api/test/mvp.test.ts`에 유휴 스냅샷 생략, OCR 대기 중 0 커밋, 동시 `snapshot()` 합치기, `onWorkQueued` 알림, 프론트 `nextPollMs` 회귀 테스트를 추가했습니다.
- 로컬 환경에서 `docs:sync`, `deploy:config:check`, `architecture:check`, `typecheck`, 전체 `npm test`, `build`, `docs:check`, `docs:coverage`, `format:check`를 실행해 확인했습니다(합성·로컬 기준, 실제 원격 DB/외부 AI/배포 미실시).

## 미완료·후속 작업

- 원격 push·PR·Railway/Vercel 배포는 사용자 확인 후 진행합니다.
- 데이터가 수백 건 이상으로 커질 경우 2단계(`service_snapshot` 누적 테이블 분리 및 페이지네이션 조회 전환)는 별도 DB 마이그레이션 작업으로 진행합니다.
