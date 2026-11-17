# 고민 편지 목록·분류

접수 현황은 폴더가 기본입니다. `folders.ts`는 동일 공통 저장소에서 폴더 ID별 전체 상태 집계와 메타데이터/편지 검색·정렬을 계산하고 `IntakeFoldersTable.tsx`는 표시만 합니다. 폴더를 열면 기존 `IncomingLettersPage.tsx`의 편지 목록/상세/일괄 분류를 재사용합니다. 다른 작업함의 기본 개별 편지 조회와 공통 ID, 업로드·분석·직원 결정은 유지합니다.

`AssignmentsPage.tsx`는 일반 편지의 공개·선택자·선택 시각·답장 제출/검수 이력을 조회합니다. 승인·반려 배정 버튼은 없습니다. 우체부는 일반 확정 편지를 선택한 즉시 작성하며 고위험군 담당자는 회의에서 결정합니다. `../prototype/selection.ts`가 기존 일반 편지 승인 대기를 보수적으로 복원하고 불명확 기록은 이 화면에 남깁니다.

`IncomingLettersPage.tsx`는 합성 폴더·목록·편지 분류 UI입니다. 데이터와 처리 규칙은 `../prototype`의 저장소/상태 전이에 위임합니다. 실제 API 호출은 없습니다. `docs/features/incoming-letters.md`와 `docs/features/letter-prototype.md`를 먼저 읽으세요.

`mailboxes.ts`는 동일 원 편지 데이터의 단계별 조회 조건과 통계·필터·경로를 관리합니다. 직원 메뉴는 접수·검토·보류·우체부 전달 네 개이고 분석 진행/분류 종료 기록의 기존 경로도 유지합니다. `HeldLetterPanel.tsx`는 보류 편집 UI이며 업무 규칙은 `transitions.ts`에 있습니다. 답장 가이드라인 검수는 별도 `reply-review` 영역입니다. `docs/features/letter-mailboxes.md`, `docs/features/staff-workflows.md`를 참고하세요.

새 접수 편지 불러오기는 `useIntake`와 `PrototypeDataService`로 봉사자가 이미 업로드한 묶음을 조회/확인합니다. 생성 기능은 시연 도구로 분리했습니다. 확인 상태는 `inbox.folderIds`이며 분석 진행과 독립적입니다. `docs/features/role-data-flow.md`를 참고하세요.
