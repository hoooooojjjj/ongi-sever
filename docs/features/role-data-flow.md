<!-- feature: {"id":"role-data-flow","title":"역할별 웹 진입·공통 접수 데이터 연결","owner":"대시보드","status":"개발 중","paths":["apps/dashboard/src/features/prototype/data-service.ts","apps/dashboard/src/features/prototype/useIntake.ts","apps/dashboard/test/role-data-flow.test.ts","apps/dashboard/src/features/prototype/service.ts","apps/dashboard/src/features/prototype/mock-service.ts","apps/dashboard/test/data-service.test.ts"]} -->

# 역할별 웹 진입·공통 접수 데이터 연결

## 목적

봉사자 업로드·직원 접수 폴더/분류/보류·고위험군 회의·우체부 자율 선택/답장 업로드·직원 답장 검수 모듈을 포함합니다. App·사이드바·전역 스타일·전체 역할 진입 연결은 6번입니다. 같은 공개 서비스와 합성 ID/상태를 공유합니다.

## 현재 가능한 것

화면 → PrototypeDataService → Mock 어댑터 → Repository를 사용합니다. 화면은 내부 execute 명령을 직접 호출하지 않습니다. 업로드 즉시 접수 데이터를 저장하고 직원 조회/확인은 데이터를 새로 생성하지 않습니다. OCR/AI 관찰은 접수 조회와 독립적입니다.

일반 확정·보류·회의·선택 잠금·답장 수정/재제출·반려/재선택·직원 통과는 공통 전이를 사용합니다. 봉사자 업로드·직원 접수 폴더/분류/보류·고위험군 회의·우체부 자율 선택/답장 업로드·직원 답장 검수 모듈을 포함합니다. App·사이드바·전역 스타일·전체 역할 진입 연결은 6번입니다.

Provider는 주입한 공개 서비스 또는 기본 Mock 구성을 구독하며 오류 중 복구 UI를 표시합니다. useIntake는 조회 영수증으로 확인합니다. 제출 데이터는 같은 출처·프로필 탭에서만 공유합니다. useStoredState 초안은 탭 병합·Web Locks·공통 저장 오류 차단을 제공하지 않습니다.

## 아직 안 되는 것

실제 인증·API·DB·OCR·AI·발송·다중 기기 공유는 없습니다. 편지·답장·전사·분석은 합성 자료이며 AI 추천은 직원 결정과 분리합니다. 자동 폐기·승인·공개·발송은 하지 않습니다. 모듈 구현을 전체 웹앱 연결 완료로 해석하지 않습니다. App·짧은 개발 별칭 /upload, /postman의 Vite 설정은 6번입니다.

## 관련 코드·API

### 서비스 경계와 교체 절차

service.ts의 안정된 snapshot/구독·업무·processing/recovery/demo 포트를 API/캐시 어댑터가 구현하여 Provider에 주입합니다. processing.start/resume는 관찰이며 분석 실행 API가 아닙니다. 시연 생성/초기화는 운영 API로 매핑하지 않습니다.

### 백엔드 담당자와 협의 필요

인증 principal·객체 권한·서버 상태/버전·멱등성·동시 선택 잠금·이벤트 순서·페이지 나눔·오류/재시도 계약이 필요합니다. 다른 기기 공유는 실제 백엔드가 원본이어야 합니다.

## 검증 방법

격리된 index 스냅샷에서 타입/빌드와 다음 테스트 파일을 확인합니다: mailboxes.test.ts, review-routing.test.ts, revision-feedback.test.ts, prototype.test.ts, data-service.test.ts. 브라우저 전체 여정은 6번에서 검증합니다. 과거 이력의 검사 수치와 이번 실행을 구분합니다.

## 다음 작업

남은 역할 화면을 App·메뉴에 연결하고 격리 브라우저 전체 여정을 검증합니다. 실제 인증/저장과 다중 기기 동기화는 후속입니다.
