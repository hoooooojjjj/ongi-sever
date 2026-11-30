# 2026-11-30 명령 실행 직후 스냅샷 갱신 경합 수정

## 변경 내용

- `apps/dashboard/src/features/prototype/api-service.ts`
  - `refresh(force = false)` 옵션을 추가해 `command()`(예: 우체부 `claim`, 직원 `classify` 등) 완료 직후에는 기존에 진행 중이던 낡은 폴링 `inflight`를 재사용하지 않고 반드시 커밋 이후의 최신 `/snapshot`을 요청하도록 수정했습니다.
  - 요청 순번(`refreshSeq` / `appliedSeq`) 가드를 추가해 먼저 출발한 구버전 응답이 나중에 도착해 최신 상태를 덮어쓰지 않도록 보호했습니다.
- `apps/api/src/modules/dashboard/mvp/service.ts`
  - `transaction()`에서 `this.store.commit(...)` 완료 직후 `this.inflightSnapshotLoad = undefined`로 이전 스냅샷 병합 캐시를 무효화해, 커밋 직후 들어오는 `/snapshot` 요청이 항상 최신 DB를 읽도록 수정했습니다.

## 확인 방법

- `/postman`에서 편지 상세 → `내 답장함에 담기` → `내 답장함으로 가기`를 눌렀을 때 백그라운드 폴링과 겹치더라도 새로고침 없이 방금 담은 편지가 즉시 표시되는지 확인합니다.
