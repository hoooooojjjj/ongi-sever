# 편지 분류 확정 시 `INVALID_MVP_REQUEST` 오류 수정

## 달라지는 점

- 상세 검토 화면(`LetterReviewDetail`)에서 편지 분류를 확정할 때 `category: undefined`가 전달되어 배포(MVP) 서버에서 `400 Bad Request (INVALID_MVP_REQUEST)`가 발생하던 문제를 수정했습니다.
- `apps/dashboard/src/features/prototype/api-service.ts`의 `classify`에서 `category`, `memo`, `riskSignal`이 `undefined`여도 기본값(`"기타"`, `""`, `""`)이 유지되도록 수정했습니다.
- `apps/api/src/modules/dashboard/mvp/domain.ts`의 `commands.classify` 스키마에서 레거시 `category` 필드에 `.default("기타")`를 적용해 구버전/캐시 클라이언트와의 하위 호환성을 확보했습니다.

## 변경 이유·영향 영역

- `LetterReviewDetail.tsx`가 AI 분석 완료 편지 분류 시 `category: undefined`를 넘기면서 `{ category: "기타", ...args }` 전개 결과 `category`가 `undefined`로 덮어씌워지고, `JSON.stringify`에서 키가 제거되어 서버 Zod 검증에 실패했습니다.
- 영향 파일: `apps/dashboard/src/features/prototype/api-service.ts`, `apps/api/src/modules/dashboard/mvp/domain.ts`, `apps/api/test/mvp.test.ts`, `docs/features/mvp-backend.md`.

## 검증

- `apps/api/test/mvp.test.ts`에 `category` 생략 및 `undefined` 전달 회귀 테스트를 추가했습니다.
- 로컬 환경에서 `npm run finish` 실행(합성·로컬 테스트 기준, 외부 OCR/AI 및 원격 배포 미실시).

## 미완료·후속 작업

- 원격 저장소 push 및 Vercel/Railway 재배포는 사용자 확인 후 별도로 진행합니다.
