# 2026-11-23 우체부 앱(`/dashboard/postman/`) P-01~P-05 모바일 개편 및 14일 미열람 자동 포기

## 달라진 점

- **공통 모바일 앱웹 셸 적용 (`App.tsx`, `styles.css`)**: `/dashboard/postman/`에도 `/dashboard/upload/`와 동일한 `mobile-app-shell` / `mobile-app-main` 최상위 반응형 레이어를 적용하고, 봉사자·우체부 모바일 화면의 전역 초록색 성공 토스트(`TaskFeedback`의 `message`)를 제거했습니다.
- **P-01 / P-04 탭 및 카드 개편 (`PostmanPage.tsx`)**:
  - 상단 세그먼트 탭(`고민 편지 고르기` / `내 답장함`, 선택=흰색)으로 통일하고 편지 고유 코드(해시값) 노출을 제거했습니다.
  - 카테고리 칩을 15px(선택=베이지)로 키우고, 카드 미리보기를 텍스트 앞 2줄로 표시합니다.
  - `내 답장함` 정렬을 **수정 요청 → 작성 중/미작성 → 답장 완료** 순으로 변경하고, 수정 요청 카드(연한 빨강·`수정 요청` 배지·사유 목록·`고민 다시 보기`·재전송 모달 사유 재노출), 작성 중 카드(흰색·베이지 `작성 중` 배지), 문서 SVG 아이콘 가이드라인 행(구분선 제거)을 적용했습니다.
- **P-02 상세 전체 화면 & P-02-1 담기 안내 모달**: 편지 선택 시 모달 대신 독립 전체 화면(`✕` 뒤로가기, `텍스트`/`사본` 탭, `내 답장함에 담기`)으로 표시하고, 담기 직후 `내 답장함` 이동 안내 모달(P-02-1)을 표시합니다.
- **P-05 작성 가이드라인 독립 페이지 (`PostmanGuidelineView.tsx`)**: Figma(`node-id=972-851`) 스펙에 맞춰 모달 대신 전체 페이지로 구현했습니다.
- **`lastOpenedAt` 기록 및 14일 미열람 자동 포기 (`model.ts`, `transitions.ts`, `service.ts`, `data-service.ts`, `api-service.ts`, `apps/api/src/modules/dashboard/mvp/domain.ts`)**:
  - 우체부가 담은 편지를 열람할 때 `openLetter`로 `lastOpenedAt`을 기록하고, 14일 이상 미열람 시 자동으로 `available`로 반환(`자동 포기` 이력 기록)합니다.

## 검증

- `apps/dashboard/test/prototype.test.ts`: `lastOpenedAt` 갱신 및 14일 미열람 자동 포기 단위 테스트 추가 및 통과
- `npm run docs:sync && npm run docs:check && npm run docs:coverage:strict && npm run typecheck && npm run build && npm run format:check` 실행 확인

## 미완료 사항

- 우체부 답장 촬영·전송 확인(P-06 → P-06-1 / P-06-2 → P-07 → P-08) 전용 화면 개편은 다음 단계로 진행 예정
