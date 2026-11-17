<!-- feature: {"id":"role-data-flow","title":"역할별 웹 진입·공통 접수 데이터 연결","owner":"대시보드","status":"개발 중","paths":["apps/dashboard/src/features/prototype/service.ts","apps/dashboard/src/features/prototype/mock-service.ts","apps/dashboard/src/features/prototype/data-service.ts","apps/dashboard/test/data-service.test.ts"]} -->

# 역할별 웹 진입·공통 접수 데이터 연결

## 목적

첫 커밋은 역할별 화면이 공유할 서비스 계약과 Mock 구현을 준비합니다. 현재 React 시작 화면과는 아직 연결하지 않습니다.

## 현재 가능한 것

`PrototypeDataService → data-service.ts Mock 어댑터 → Repository` 경계를 제공합니다. `mock-service.ts`가 저장소·처리 서비스를 조합하며 저장 어댑터와 가짜 시계를 주입할 수 있습니다.

- 묶음 업로드·폴더/편지 조회·새 접수 조회/확인·처리 상태 관찰.
- 분류·보류 편집/해제·회의 시작/결정/종료·정밀 검토 지정.
- 일반 편지 자율 선택/해제·답장 제출·수정본 재제출·직원 검수.
- snapshot/변경 구독과 processing/recovery/demo 하위 포트.

직원 불러오기는 이미 저장된 묶음/답장을 조회합니다. 합성 생성은 demo 포트로 구분합니다. 폴더 ID·편지 ID·답장 버전으로 중복을 방지하고 새 답장 확인 버전을 저장합니다.

공통 업무 데이터는 같은 출처·브라우저 프로필의 localStorage와 storage 이벤트로 공유하며 Web Locks로 가능한 환경의 명령을 직렬화합니다. 해당 기능이 없는 환경은 단일 탭 시연 범위입니다. 실제 공통 DB나 여러 기기 동기화가 아닙니다. 저장 오류 중에는 원본을 보존하고 서비스 명령도 실패합니다.

## 아직 안 되는 것

React Provider 주입·역할별 URL·업로드/검수 화면·미제출 초안 저장/동기화·복구 UI는 후속 커밋입니다. 실제 API·DB·로그인·SMS·서버 권한은 연결하지 않습니다. 현재 서비스 테스트의 전체 업무 흐름 성공은 실제 화면·인증·운영 환경 검증이 아닙니다.

## 관련 코드·API

- `service.ts`: 공개 입력 타입·업무 명령·관찰·복구·시연 포트. Repository/내부 명령을 UI 계약으로 노출하지 않습니다.
- `mock-service.ts`: 기본 Mock 구성.
- `data-service.ts`: 읽기와 이름 있는 업무 메서드를 Repository 내부 명령으로 변환.
- `data-service.test.ts`: 서비스만 사용하는 업무 흐름·관찰·복구·UI 내부 의존 금지 검사.

향후 API/캐시 어댑터가 같은 인터페이스를 구현하고 후속 Provider에 주입됩니다. `getSnapshot`은 안정된 동기 캐시를 반환해야 하며 네트워크는 별도 관찰/조회에서 처리합니다. `processing.start/resume`는 관찰 연결이고 실제 분석 실행 명령이 아닙니다. demo 생성/초기화는 운영 API에 연결하지 않습니다.

서버 DTO/상태는 현재 모델과 동일하다고 가정하지 않습니다. 인증 principal·객체 권한·ID/업로드 멱등성·버전/낡은 응답·동시 선택 잠금·이벤트 순서·페이지 나눔·오류/재시도·보관 정책을 백엔드 담당과 합의한 뒤 매핑해야 합니다. 실제 엔드포인트는 정의하지 않습니다.

## 검증 방법

격리 스냅샷에서 `node --import tsx --test apps/dashboard/test/data-service.test.ts`와 공통 4개 테스트·대시보드 타입 검사를 실행합니다. 메모리 저장소와 가짜 시계로 접수·보류·회의·선택·수정/재제출·반려/재선택·직원 통과·새로고침에 해당하는 재구성을 검사합니다. [과거 서비스 변경 기록](../changes/2026-11-17-frontend-service-boundary.md)의 UI·브라우저 결과와 구분합니다.

## 다음 작업

React 화면 → 공개 서비스 → Mock 어댑터 → Repository 흐름으로 Provider·UI를 연결합니다. 미제출 초안은 제출 데이터와 별도이며 이후 화면 도입 시 저장·탭 동기화 한계를 별도 문서화합니다.
