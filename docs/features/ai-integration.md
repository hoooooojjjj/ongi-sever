<!-- feature: {"id":"ai-integration","title":"AI 공개 연결 지점","owner":"AI·공동","status":"검증됨","paths":["apps/api/src/modules/ai/index.ts","apps/api/src/modules/ai/ai.module.ts","apps/api/src/modules/ai/ai.gateway.ts","apps/api/src/modules/ai/letter-categories.ts"]} -->

# AI 공개 연결 지점

## 목적

업무 서버가 AI 내부 구현을 몰라도 기존 작업 서비스를 사용할 수 있게 합니다.

## 현재 가능한 것

스냅샷 답장 필요성 호출은 키워드 최대 5개를 함께 추출해 업무 계층에 전달한다. 추가 모델 호출은 없으며 단독 임시 분석 API의 기본 응답·판정 기준은 유지한다.

Gateway가 문서 스냅샷 분석·사진 검증과 OCR 접수/조회 및 답장 전후 분석 접수/조회를 기존 서비스에 위임합니다. 원래 입력 검증과 소유권·버전 검사를 유지합니다.

## 아직 안 되는 것

직원 인증 계정과 principal의 매핑은 후속입니다. 공유 MVP는 서버가 지정한 principal과 업무 문서 버전으로 원 사연·답장을 연결합니다.

## 관련 코드·API

- `apps/api/src/modules/ai/index.ts`
- `apps/api/src/modules/ai/ai.module.ts`
- `apps/api/src/modules/ai/ai.gateway.ts`

## 검증 방법

기존 AI 통합 테스트와 Gateway 입력 검증·영역 경계 검사를 실행합니다. 실제 공급자 호출은 하지 않습니다.

## 다음 작업

직원 인증·업무 엔티티 개발 시 검증된 서버 identity와 원 편지·답장 연결을 통해 Gateway를 호출합니다.

## 2026-11-18 공유 MVP 연결

명시적 MVP 모드의 실제 서버 연결을 추가했습니다. 기존 Mock/AI 테스트 계약과 구분하며 [업무 서버 기능](mvp-backend.md)과 [설정·보관·제한](../MVP_BACKEND.md)을 참고하세요. 원격 DB 적용과 외부 호출은 별도 검증입니다.
