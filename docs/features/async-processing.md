<!-- feature: {"id":"async-processing","title":"비동기 OCR·AI 처리 상태 시연","owner":"대시보드","status":"개발 중","paths":["apps/dashboard/src/features/prototype/processing-model.ts","apps/dashboard/src/features/prototype/processing.ts","apps/dashboard/src/features/prototype/mock-processing-service.ts","apps/dashboard/test/processing.test.ts","apps/dashboard/src/shared/ui/ProcessingStatus.tsx","apps/dashboard/src/features/prototype/PrototypeProcessingPanel.tsx"]} -->

# 비동기 OCR·AI 처리 상태 시연

## 목적

두 번째 커밋에서는 첫 커밋의 비동기 Mock 작업 위에 공통 상태 표시와 서비스 조회·재시도 연결 컴포넌트를 추가합니다. 실제 업무 목록/상세에 배치하는 작업은 후속입니다. 실제 OCR·AI를 실행하지 않습니다.

## 현재 가능한 것

- 업로드/답장 접수 직후 ID와 페이지를 저장하고 분석은 별도 대기 작업으로 등록합니다.
- OCR은 `pending/processing/completed/failed/unreadable`, AI는 `pending/processing/completed/failed/skipped`를 독립 관리합니다.
- 편지·답장별 작업 ID·입력 버전·시도 차수·예정 시각으로 각각 진행합니다. OCR 실패·판독 불가는 AI를 생략하고 직원 직접 확인 대상으로 남깁니다.
- 가짜 시계로 합성 성공/실패·판독 불가·재시도·재진입 복원·중복 완료 방지·오래된 작업 응답 거절을 검사합니다.
- 상태 조회·구독·오류·명시적 재시도를 [공개 서비스](role-data-flow.md)로 제공합니다. Mock 서비스만 타이머를 소유합니다. 관찰 재연결과 분석 재시도는 구분합니다.
- 저장 오류가 있으면 후속 쓰기를 차단하고 처리 오류를 알립니다. 직원 분류·보류·답장 검수는 가상 분석 결과가 변경하지 않습니다.

- ProcessingStatus는 외부 상태·집계·재시도 콜백·피드백을 표시하며 Mock·Repository·업무 훅을 직접 호출하지 않습니다.
- PrototypeProcessingPanel이 공개 서비스의 상태를 조회하고 명시적 retry 콜백을 연결합니다. Provider의 업무 snapshot 구독이 상태 변경을 React에 전달하며 화면 내부에 가상 분석 타이머를 두지 않습니다.

## 아직 안 되는 것

현재 시작 화면에는 이 처리 상태를 연결하지 않습니다. 공통 패널·재시도 콜백·Provider 수명주기는 준비되어 있지만 실제 접수/검수 목록·통계·상세 배치와 전체 사용자 여정은 이후 커밋입니다. 실제 OCR/AI·polling·SSE·WebSocket·서버 Worker·운영 DB·품질/신뢰도 검증은 없습니다.

## 관련 코드·API

- `processing-model.ts`: 작업 상태·버전·시각과 조회용 판단.
- `processing.ts`: 합성 작업 등록·단계 진행·재시도와 오래된 응답 방지.
- `mock-processing-service.ts`: Mock 예약·상태 구독·재진입·오류 통지.
- `processing.test.ts`: 메모리 저장소와 가짜 시계 검증.

실제 API 어댑터는 `PrototypeDataService.processing`을 구현해야 합니다. 내부 `processingTick`을 서버 요청으로 매핑하거나 상태 조회를 위해 분석 실행 API를 반복 호출하지 않습니다. 실제 주소는 미정이며 서버 상태와 별도 매핑이 필요합니다.

## 검증 방법

첫 커밋과 두 번째 커밋 대상만 있는 격리 스냅샷에서 `node --import tsx --test apps/dashboard/test/processing.test.ts`를 실행하고 첫 커밋 4개 회귀와 shared-ui.test.ts·role-data-flow.test.ts, 타입/빌드도 함께 확인합니다. 공통 UI 검사는 상태별 표시와 재시도 props·실행 권한의 분리를 확인하며 실제 전체 대시보드 화면 검증과 구분합니다. [과거 비동기 개발 기록](../changes/2026-11-17-async-mock-processing.md)의 브라우저 결과는 당시 전체 작업본 기록입니다.

## 다음 작업

준비된 상태 UI·기능 래퍼를 실제 업무 목록/상세와 통계에 배치합니다. 실제 서버의 작업·입력/결과 버전·관찰 이벤트·재시도 계약은 백엔드 담당과 합의합니다.
