# 답장 목록·검수

W-10은 기본 수정 항목만 선택해도 제출할 수 있고 ‘기타 (간단한 것)’에만 추가 메시지가 필수입니다. `../prototype/revision-feedback.ts`의 공통 검증을 UI와 상태 전이에서 사용합니다. 직원 항목(`feedbackIssues`)과 선택 메시지(`message`)는 별도 저장하며 우체부 카드·재제출 이력을 유지합니다.

`ReplyReviewPage.tsx`는 합성 답장 목록·상세·수정 요청/반려 UI입니다. 원 편지 연결과 상태 변경은 `../prototype`에 위임합니다. 실제 AI·서버 호출은 없습니다. `docs/features/reply-review.md`와 `docs/features/letter-prototype.md`를 먼저 읽으세요.

`mailboxes.ts`는 답장 접수·검수 대기·버전별 수정 요청/반려·직원 통과 기록의 순수 조회와 통계를 관리합니다. 원 편지 분류와 UI/데이터 집계를 분리하며 공통 분석 요약·접는 상세 필터를 사용합니다. 메뉴와 기존 주소 호환은 `docs/features/staff-workflows.md`에 있습니다.

새 답장 불러오기는 `useIntake`/`PrototypeDataService`로 이미 제출된 답장을 조회하고 `inbox.replyVersions`에 확인 버전을 저장합니다. v2는 v1 확인 뒤에도 새 수정본으로 조회하며 실제 답장 생성은 우체부 제출 또는 별도 시연 도구에서만 수행합니다. `docs/features/role-data-flow.md`를 참고하세요.
