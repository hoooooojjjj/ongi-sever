<!-- feature: {"id":"review-efficiency","title":"직원 빠른 확인·정밀 검토","owner":"대시보드","status":"개발 중","paths":["apps/dashboard/src/features/prototype/review-routing.ts","apps/dashboard/src/features/prototype/QuickReviewCards.tsx","apps/dashboard/src/shared/ui/ReviewModeTabs.tsx"]} -->

# 직원 빠른 확인·정밀 검토

## 목적

두 번째 커밋에서는 첫 커밋의 적격성·버전 확인 규칙을 사용하는 공통 빠른 확인 카드와 검토 모드 탭을 추가합니다. 실제 고민 편지·답장 업무 목록에 배치하는 작업은 후속입니다.

## 현재 가능한 것

- OCR/AI 완료 여부, 직원 검토 상태, 가이드라인 항목·근거 유무로 빠른 확인 가능 여부와 정밀 검토 사유를 계산합니다.
- 직원의 명시적 정밀 지정과 보류를 존중하고 가상 분석 완료가 이를 해제하지 않습니다.
- 사본·텍스트·분석 작업·추천·직원 상태의 fingerprint를 확인해 오래된 빠른 확인 확정을 거절합니다.
- 적격 AI 추천도 직원 확인을 거쳐야 분류/답장 검수가 확정됩니다. 숫자 신뢰도 기준을 새로 만들거나 자동 승인하지 않습니다.

- QuickReviewCards는 Provider의 공개 서비스와 확인 콜백을 사용해 직원 명시적 확인·정밀 검토 지정을 연결합니다. ReviewModeTabs는 전달된 모드와 변경 콜백을 표시합니다.

## 아직 안 되는 것

공통 카드·검토 모드 탭은 준비되어 있으나 실제 업무별 통합 목록·일괄 처리 배치와 전체 브라우저 사용자 여정은 후속입니다. 전용 `review-routing.test.ts`는 양쪽 편지함 조회 모듈과 함께 이후 커밋에 포함합니다. 실제 가이드·신뢰도 보정·서버 결과 버전·운영 자동 판정은 구현하지 않습니다.

## 관련 코드·API

`review-routing.ts`는 분류/답장 검토의 적격성·사유·직원 확인 stamp를 계산합니다. `transitions.ts`가 최종 명령 시 확인을 검증합니다. 공개 서비스는 정밀 검토 지정과 직원 최종 판단을 별도 메서드로 제공합니다. 실제 API 계약은 아닙니다.

## 검증 방법

이번 스냅샷은 대시보드 타입/빌드와 `prototype.test.ts`, `repository.test.ts`, `processing.test.ts`, `data-service.test.ts`에 shared-ui.test.ts·role-data-flow.test.ts를 더해 공통 업무·저장·서비스·표시 UI 회귀를 확인합니다. 전용 빠른 확인 8개 검사나 브라우저 검증을 이번 단계에서 통과했다고 표시하지 않습니다.

## 다음 작업

공통 카드·탭을 양쪽 업무 목록에 배치하고 전용 단위 테스트와 최종 화면 연결 후 전체 브라우저 검증을 추가합니다. 실제 서버는 현재 로컬 fingerprint를 대신할 입력/결과 버전을 제공해야 합니다.
