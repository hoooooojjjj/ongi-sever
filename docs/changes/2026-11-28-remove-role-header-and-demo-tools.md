# 상단 역할 헤더(로고·로그아웃), 시연 로그인 및 전 화면 시연 도구 토글 제거

## 달라지는 점

- `App.tsx`에서 봉사자·우체부 앱 상단의 `✉ 온기종기` 로고·로그아웃 헤더(`.role-header`)와 시연 로그인 화면(`DemoLogin`)을 제거해 진입 시 바로 업무 화면이 표시되도록 변경했습니다.
- 전역 상단 및 각 화면(`App.tsx`, `VolunteerPage.tsx`, `VolunteerReviewList.tsx`, `PostmanReplyReviewView.tsx`, `PrototypePageEditor.tsx`)의 `시연 도구` / `시연 설정` / `샘플로 테스트` 접기 토글을 모두 제거했습니다.

## 변경 이유·영향 영역

- 당분간 로그인 없이 피그마 디자인과 동일한 깔끔한 모바일 앱·대시보드 화면을 유지하기 위한 정리입니다.
- 영향 파일: `apps/dashboard/src/app/App.tsx`, `apps/dashboard/src/features/volunteer/VolunteerPage.tsx`, `apps/dashboard/src/features/volunteer/VolunteerReviewList.tsx`, `apps/dashboard/src/features/postman/PostmanReplyReviewView.tsx`, `apps/dashboard/src/features/prototype/PrototypePageEditor.tsx`.

## 검증

- `npm run format`, `docs:sync`, `deploy:config:check`, `architecture:check`, `typecheck`, `npm test`, `build`, `docs:check`, `docs:coverage`, `format:check` 통과 확인(로컬 빌드·자동 테스트 기준).

## 미완료·후속 작업

- 실제 직원·봉사자·우체부 인증 기능은 추후 별도 작업으로 도입합니다.
