# 2026-11-30 우체부 2주 미작성 리마인드 팝업 및 3주 자동 반환

## 변경 요약

- **3주(21일) 자동 반환 기준 전환** (`apps/api/src/modules/dashboard/mvp/domain.ts`, `service.ts`, `apps/dashboard/src/features/prototype/transitions.ts`):
  - 자동 반환 기준을 기존 14일 미열람에서 **`내 답장함에 담기` 시점(`selectedAt`) 기준 21일(3주) 미작성**으로 변경했습니다.
  - `MvpService.snapshot()` 조회 시에도 21일 경과한 `claimed` 편지를 자동 반환하고 이력에 이전 우체부 ID를 남겨, `/postman` 접속 즉시 내 답장함에서 제거되고 편지 리스트로 돌아갑니다.
  - 자동 반환 이벤트 기록 시 `service_events.actor` 외래키 제약(`service_actors.id`)에 맞춰 `"시스템"` 대신 `"system"`으로 기록하도록 수정했습니다.
- **2주 리마인드 & 3주 반환 안내 팝업** (`apps/dashboard/src/features/postman/reminders.ts`, `PostmanNoticeModal.tsx`, `PostmanPage.tsx`, `styles.css`):
  - Figma `#1123:43` 모달 디자인을 기반으로 `/postman` 진입 즉시 별도 페이지 이동 없이 팝업을 노출합니다.
  - **2주(14~20일) 미작성**: `아직 답장을 기다리는 편지가 있어요` + 남은 일수 안내 + `답장하러 가기`(내 답장함 이동) / `나중에 답장할게요`(세션 동안 숨김).
  - **3주(21일+) 자동 반환**: `편지가 다시 편지함으로 돌아갔어요` + `편지함 둘러보기`(확인 후 `localStorage`에 기록해 중복 노출 방지).
- `apps/dashboard/test/postman-reminders.test.ts` 단위 테스트 추가 및 `prototype.test.ts`·문서 갱신.

## 검증 방법

- 대시보드·도구 단위 테스트, 타입체크, 빌드, 문서 동기화/커버리지, 포맷 검사 확인
- 실제 외부 OCR/AI 호출·원격 DB 적용은 실행하지 않았습니다.
