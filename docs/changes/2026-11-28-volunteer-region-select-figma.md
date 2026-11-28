# 봉사자 앱 V-01 수거 지역 선택 화면 피그마 정렬

## 달라지는 점

- 봉사자 앱(`/dashboard/upload/`) 첫 화면(V-01)을 피그마 디자인(`930:28`, `1117:23`, `1129:6`, `1321:860`)에 맞춰 촬영 전 **수거 지역 선택 전용 화면**으로 분리했습니다.
- 수거 지역을 고르기 전에는 `선택` 플레이스홀더와 비활성 회색(`#F2F2F1`) `다음` 버튼을 표시하고, 커스텀 드롭다운(선택 항목 `#FFF6C7` + 체크 아이콘 + 3px 스크롤바)에서 지역을 고르면 노란색(`#FDD509`) `다음` 버튼이 활성화되며 고른 지역을 `localStorage`에 기억합니다.
- 수동 `수거 일시` 입력을 제거하고, 편지 묶음 업로드 시점의 시각을 자동으로 기록합니다.
- V-01-3(`VolunteerReadyView.tsx`)과 V-04(`VolunteerReviewList.tsx`)를 별도 화면으로 분리하고 공통 3열 썸네일 그리드(`VolunteerLetterGrid.tsx`, 피그마 `930:194` 복수 장 스택·배지 반영)를 추출했습니다.
  - **V-01-3**: V-01 `다음` 클릭 및 V-04 `<` 뒤로가기 시 진입. 0명일 때 `촬영한 고민 편지 0명` + 촬영 카드(`아직 촬영한 편지가 없어요`) + 비활성 `업로드하기`, N명일 때 `촬영한 고민 편지 N명` + 동일 패딩 촬영 카드(빈 문구 제거) 아래 `+ 더 찍기` 없는 3열 그리드 + 활성 `업로드하기`. 촬영하기 클릭 시 V-04 `+ 더 찍기`와 동일하게 기존 임시 편지 뒤에 누적 추가되며 IndexedDB(AES-GCM 256-bit)에 보관됩니다.
  - **V-04**: 촬영 후 `편지 보내기`로 진입. `{N}명의 고민 편지` + `+ 더 찍기` 포함 3열 그리드 + `{N}명의 고민 편지 업로드하기`.

## 변경 이유·영향 영역

- 피그마 최종 발표자료 디자인과 봉사자 초반 진입 흐름을 일치시키기 위한 UI/UX 개편입니다.
- 영향 파일: `apps/dashboard/src/features/volunteer/VolunteerPage.tsx`, `apps/dashboard/src/app/styles.css`, `docs/features/camera-capture.md`.

## 검증

- `npm run format`, `docs:sync`, `deploy:config:check`, `architecture:check`, `typecheck`, `npm test`, `build`, `docs:check`, `docs:coverage`, `format:check` 통과 확인(로컬 빌드·자동 테스트 기준, 실기기 확인은 별도).

## 미완료·후속 작업

- 원격 push·PR·배포는 사용자 확인 후 진행하며, 봉사자/우체부 앱 후속 화면 피그마 정렬을 순차 진행합니다.
