# 2026-11-30 우체부 내 답장함(`/postman`) 현황 요약 바 추가

## 변경 요약

- `apps/dashboard/src/features/postman/summary.ts`를 추가하고 `PostmanPage.tsx`의 P-04 내 답장함 헤더(`손편지로 답장을 써 주세요`) 하단에 컴팩트한 2열 현황 요약 바(`작성 필요` / `작성 완료`)를 배치했습니다.
  - `작성 필요`: `claimed` + `assignment_pending` + `revision` (1통 이상 시 웜 앰버 강조)
  - `작성 완료`: `review` + `shipping` (1통 이상 시 그린 강조)
- `apps/dashboard/src/app/styles.css`에 기존 우체부 모바일 카드 테마(`#ffffff`, `#d6d2c8`, `#6e6b61`)와 통일된 컴팩트 스타일을 추가했습니다.
- `apps/dashboard/test/postman-summary.test.ts` 단위 테스트와 `docs/features/postman-mobile.md` 문서를 갱신했습니다.

## 검증 방법

- 대시보드·도구 단위 테스트, 타입체크, 빌드, 문서 동기화/커버리지, 포맷 검사 확인
- 실제 외부 OCR/AI 호출·원격 DB 적용은 실행하지 않았습니다.
