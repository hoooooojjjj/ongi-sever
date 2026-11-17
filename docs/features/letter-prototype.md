<!-- feature: {"id":"letter-prototype","title":"전체 편지 처리 합성 웹 프로토타입","owner":"대시보드","status":"개발 중","paths":["apps/dashboard/src/features/prototype/model.ts","apps/dashboard/src/features/prototype/fixtures.ts","apps/dashboard/src/features/prototype/transitions.ts","apps/dashboard/src/features/prototype/migrations.ts","apps/dashboard/src/features/prototype/repository.ts","apps/dashboard/src/features/prototype/selection.ts","apps/dashboard/src/features/prototype/revision-feedback.ts","apps/dashboard/test/prototype.test.ts","apps/dashboard/test/repository.test.ts"]} -->

# 전체 편지 처리 합성 웹 프로토타입

## 목적

기능별 커밋 1단계의 공통 데이터·업무 규칙·저장 보호 기반입니다. 이 스냅샷에는 역할별 React 화면이나 새 라우팅을 연결하지 않았으며 기존 대시보드 시작 화면을 유지합니다. 전체 서비스의 정보구조는 [IA 자료](../uiux/00-IA.png), 직원 최종 판단과 일반 편지 자율 선택은 [제품 정책](../product/PRD_ANALYSIS.md)을 따릅니다.

## 현재 가능한 것

- 화면과 독립적인 공통 모델로 접수 폴더·고민 편지·답장·페이지·버전·회의·직원 판단·이력을 연결합니다.
- 합성 편지 묶음 접수, 일반/고위험/답장 불필요/보류 분류, 회의 결정, 일반 편지 자율 선택, 답장 제출·수정·재제출·반려·직원 통과를 명령과 서비스로 검사할 수 있습니다. 새 화면에서 사용하는 단계는 후속입니다.
- 일반 확정 편지는 우체부가 선택 즉시 잠금을 얻으며 별도 직원 배정 승인을 요청하지 않습니다. 보류·미확정·고위험군은 일반 공개하지 않습니다. 고위험군의 대응과 담당자는 회의에서 결정합니다.
- 수정 요청은 같은 우체부에게 반환하고 반려는 원 편지를 다른 우체부의 선택 대상으로 복구합니다. 답장 버전·수정 항목·추가 메시지·직원 결정 버전을 보존합니다.
- AI 추천·OCR 상태·직원 결정은 독립적입니다. 늦은 가상 분석이 직원 결정을 덮어쓰지 않으며 7일 경과는 검토 기한 시연에만 사용합니다. 자동 폐기·승인·공개·발송은 하지 않습니다.
- Repository는 최초 키 부재와 읽기/JSON/마이그레이션 오류를 구분합니다. 오류 시 기존 값을 유지하고 업무 쓰기를 차단합니다. 정상 값 다시 읽기 또는 명시적 초기화만 제공합니다. 복구 화면과 초기화 확인 UI는 후속 커밋입니다.
- 정상 저장 키 `ongi.prototype.v1`와 형식 3을 유지하고 기존 ID·사본·분류·답장 버전·작업·이력을 마이그레이션합니다. 불명확한 과거 배정 대기는 임의로 복원하지 않습니다.

[비동기 처리](async-processing.md), [서비스 계약](role-data-flow.md), [빠른 확인 적격성](review-efficiency.md)은 별도 기능 문서를 참조합니다.

## 아직 안 되는 것

이 커밋만으로 봉사자·직원·우체부 전체 화면을 시연할 수 없습니다. Provider·공통 이미지 편집기·처리 패널·복구 화면·역할별 진입·브라우저 검증은 이후 커밋입니다. 실제 인증·API·DB·OCR·AI·발송·다중 기기 공유는 연결하지 않습니다.

합성 이미지와 가상 텍스트만 사용합니다. 실제 편지·개인정보를 저장하면 안 됩니다. 같은 출처·브라우저 프로필 탭의 공통 저장소 공유와 Web Locks가 없는 환경의 단일 탭 제한은 [공유 한계](role-data-flow.md)를 따릅니다. 미제출 초안 UI와 별도 초안 저장 키는 이 스냅샷에 없습니다.

## 관련 코드·API

- `model.ts`, `fixtures.ts`: 공통 모델과 합성 자료.
- `transitions.ts`, `selection.ts`, `revision-feedback.ts`: 업무 전이·과거 선택 복원·수정 요청 검증.
- `migrations.ts`, `repository.ts`: 형식 이전·저장 보호·동시 명령·구독.
- `service.ts`, `mock-service.ts`, `data-service.ts`: 공개 서비스와 Mock 구성/명령 변환.
- 프론트엔드 내부 인터페이스이며 HTTP 엔드포인트나 서버 DTO를 확정하지 않습니다.

## 검증 방법

첫 커밋 파일만 적용한 외부 격리 스냅샷에서 대시보드 타입 검사와 아래 4개 테스트 파일을 실행합니다. 메모리 저장소·가짜 시계·합성 자료를 사용합니다.

`node --import tsx --test apps/dashboard/test/prototype.test.ts apps/dashboard/test/repository.test.ts apps/dashboard/test/processing.test.ts apps/dashboard/test/data-service.test.ts`

저장 오류 후 원래 문자열 보존, 정상 저장/재조회, 비동기 단계, 서비스만 사용하는 업무 흐름을 검사합니다. 과거 변경 기록의 전체 화면·브라우저·전체 테스트 수치는 당시 완성 작업본의 결과이며 이 커밋의 검증 범위가 아닙니다. 루트 test/CI에는 이 프론트엔드 테스트가 아직 포함되지 않습니다.

## 다음 작업

공통 UI·Provider·복구 UI를 연결하고 봉사자 접수·직원 분류/회의·우체부 답장·직원 검수를 순서대로 추가합니다. 실제 API/인증·서버 상태/버전 매핑·서버 선택 잠금·여러 기기 동기화는 백엔드 담당과 별도 합의합니다.
