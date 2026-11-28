# 2026-11-28 편지 상세 실시간 분석 완료 반영 및 폴링 주기 재조정

## 변경 내용

- `apps/dashboard/src/features/prototype/api-service.ts`
  - 초기 마운트 시 빈 상태로 인해 15초(`IDLE_POLL_MS`)로 예약된 타이머가, 첫 `/snapshot` 응답에서 진행 중인 OCR/AI 작업이 감지되는 즉시 3초(`ACTIVE_POLL_MS`)로 재조정되도록 보완했습니다. 모든 작업이 끝나면 자동으로 15초 유휴 주기로 복귀해 DB 부하 증가 없이 분석 완료를 빠르게 반영합니다.
- `apps/dashboard/src/features/incoming-letters/LetterReviewDetail.tsx`
  - 사용자가 직접 수정하기 전(`!signalEdited`, `!memoEdited`)에는 서버에서 갱신된 `riskSignal`, `memo`, `holdReason`이 상세 화면에 즉시 동기화되도록 보완했습니다.
- `apps/dashboard/src/shared/ui/DocumentViewer.tsx`
  - 사용자가 탭을 직접 변경하지 않은 상태에서 OCR/AI 완료로 `initialTab`/`unreadable`이 전환될 때 뷰어 탭이 자동으로 동기화되도록 보완했습니다.

## 확인 방법

- 직원 대시보드 편지 상세 화면에서 OCR/AI 분석 진행 중인 편지를 열어둔 채 대기할 때, 분석 완료 후 3초 이내에 분석 결과·신뢰도·근거 문장·텍스트 탭·입력 필드가 새로고침 없이 모두 갱신되는지 확인합니다.
