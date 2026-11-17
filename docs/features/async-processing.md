<!-- feature: {"id":"async-processing","title":"비동기 OCR·AI 처리 상태 시연","owner":"대시보드","status":"개발 중","paths":["apps/dashboard/src/features/prototype/processing-model.ts","apps/dashboard/src/features/prototype/processing.ts","apps/dashboard/src/features/prototype/mock-processing-service.ts","apps/dashboard/src/shared/ui/ProcessingStatus.tsx","apps/dashboard/test/processing.test.ts","apps/dashboard/src/features/prototype/PrototypeProcessingPanel.tsx"]} -->

# 비동기 OCR·AI 처리 상태 시연

## 목적

Mock 비동기 작업과 공통 표시를 고민 편지 분류·답장 검수 양쪽 모듈에 연결합니다. App 연결은 6번입니다.

## 현재 가능한 것

- 접수 직후 ID·사본을 저장하며 편지/답장별 분석이 독립적으로 진행됩니다. OCR은 pending/processing/completed/failed/unreadable, AI는 pending/processing/completed/failed/skipped입니다.
- 실패·판독 불가는 직접 확인 대상으로 남고 명시적 재시도만 실행합니다. 작업 ID·입력 버전·예정 시각으로 복원하며 오래된 결과가 직원 결정을 덮지 않습니다.
- ProcessingStatus는 표시·콜백, PrototypeProcessingPanel은 공개 서비스 조회·재시도만 연결합니다. Provider 구독이 UI를 갱신하고 타이머는 Mock 서비스만 소유합니다.
- 폴더·목록·열린 상세가 같은 작업 상태를 조회합니다. 답장 검수 모듈도 같은 연결을 사용합니다. 저장 오류 차단과 OCR 유지 AI 재시도를 보존합니다.

## 아직 안 되는 것

실제 인증·API·DB·OCR·AI·발송·다중 기기 공유는 없습니다. 편지·답장·전사·분석은 합성 자료이며 AI 추천은 직원 결정과 분리합니다. 자동 폐기·승인·공개·발송은 하지 않습니다. 서버 Worker·polling·SSE·WebSocket·신뢰도 품질 검증은 없습니다. App·전체 화면 여정은 6번입니다.

## 관련 코드·API

processing-model.ts·processing.ts·mock-processing-service.ts와 공통 UI·기능 래퍼를 사용합니다. 실제 연결은 [서비스 관찰 포트](role-data-flow.md#서비스-경계와-교체-절차)를 구현하며 내부 processingTick을 서버 API로 보내지 않습니다.

## 검증 방법

격리된 index 스냅샷에서 타입/빌드와 다음 테스트 파일을 확인합니다: mailboxes.test.ts, review-routing.test.ts, revision-feedback.test.ts, prototype.test.ts, data-service.test.ts. 브라우저 전체 여정은 6번에서 검증합니다. 과거 이력의 검사 수치와 이번 실행을 구분합니다. 실제 OCR/AI 실행을 검증한 것이 아닙니다.

## 다음 작업

남은 화면과 App에 모듈을 배치합니다. 실제 작업/결과 버전·재연결 계약은 서버 담당과 합의합니다.
