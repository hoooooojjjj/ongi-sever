# 2026-11-30 우체부 내 답장함 미작성 편지 4통 제한 및 안내 모달 추가

## 변경 요약

- **백엔드 MVP & Mock 4통 제한** (`apps/api/src/modules/dashboard/mvp/domain.ts`, `apps/dashboard/src/features/prototype/transitions.ts`):
  - 우체부의 미작성(작성 필요) 편지(`claimed`, `assignment_pending`, `revision`)가 4통 이상이면 추가 선택(`claim`)을 차단(`MVP_POSTMAN_CLAIM_LIMIT`)합니다.
  - 이미 답장을 제출해 `review`·`shipping` 상태가 된 편지는 카운트에서 제외됩니다.
- **우체부 안내 모달** (`PostmanNoticeModal.tsx`, `PostmanPage.tsx`):
  - 작성 필요 편지가 이미 4통일 때 `고민 편지 고르기`에서 편지를 선택(또는 `내 답장함에 담기` 시도)하면 **`내 답장함에 편지가 가득 찼어요`** / _"이미 네 통의 편지가 담겨 있어요. 먼저 답장을 보내고 새로운 편지를 담아 주세요."_ 모달과 **`내 답장함으로 가기`** 버튼을 표시합니다.
  - P-02-1 담기 안내 모달의 제한 안내 문구도 최대 4통 기준으로 갱신했습니다.
- `apps/dashboard/test/prototype.test.ts`에 4통 제한 및 답장 제출 후 슬롯 복구 단위 테스트를 추가했습니다.

## 검증 방법

- 대시보드·도구 단위 테스트, 타입체크, 빌드, 문서 동기화/커버리지, 포맷 검사 확인
- 실제 외부 OCR/AI 호출·원격 DB 적용은 실행하지 않았습니다.
