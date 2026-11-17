<!-- feature: {"id":"review-efficiency","title":"직원 빠른 확인·정밀 검토","owner":"대시보드","status":"개발 중","paths":["apps/dashboard/src/features/prototype/review-routing.ts","apps/dashboard/src/features/prototype/QuickReviewCards.tsx","apps/dashboard/src/shared/ui/ReviewModeTabs.tsx","apps/dashboard/test/review-routing.test.ts"]} -->

# 직원 빠른 확인·정밀 검토

## 목적

고민 편지 분류·답장 검수 양쪽 모듈에서 빠른 확인 적격성과 직원 확정을 분리합니다. App 연결은 6번입니다.

## 현재 가능한 것

분석 완료·자료 완전성·직원 상태·근거로 적격성과 정밀 검토 사유를 계산합니다. 최신 사본/근거에 대한 직원 확인이 있어야 확정합니다. 사본·분석·답장 버전 변경 후 오래된 확인은 거절하고 보류·직원 정밀 지정은 늦은 AI로 해제하지 않습니다. QuickReviewCards는 공개 서비스, ReviewModeTabs는 전달 모드/콜백을 사용합니다. 임의의 신뢰도 기준이나 자동 승인을 만들지 않습니다.

## 아직 안 되는 것

실제 인증·API·DB·OCR·AI·발송·다중 기기 공유는 없습니다. 편지·답장·전사·분석은 합성 자료이며 AI 추천은 직원 결정과 분리합니다. 자동 폐기·승인·공개·발송은 하지 않습니다. 양쪽 조회 모듈과 전용 review-routing.test.ts를 이번 단계에 포함합니다. App·전체 여정은 6번입니다.

## 관련 코드·API

review-routing.ts·QuickReviewCards.tsx·ReviewModeTabs.tsx와 공통 최종 명령 검증을 사용합니다. 서버는 로컬 stamp 대신 입력/결과 버전을 제공해야 합니다.

## 검증 방법

격리된 index 스냅샷에서 타입/빌드와 다음 테스트 파일을 확인합니다: mailboxes.test.ts, review-routing.test.ts, revision-feedback.test.ts, prototype.test.ts, data-service.test.ts. 브라우저 전체 여정은 6번에서 검증합니다. 과거 이력의 검사 수치와 이번 실행을 구분합니다.

## 다음 작업

App 연결 후 양쪽 빠른 확인·정밀 검토·수정/반려 여정을 검증하고 운영 가이드/서버 버전을 합의합니다.
