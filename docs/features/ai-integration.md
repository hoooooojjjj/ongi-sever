<!-- feature: {"id":"ai-integration","title":"AI 공개 연결 지점","owner":"AI·공동","status":"검증됨","paths":["apps/api/src/modules/ai/index.ts","apps/api/src/modules/ai/ai.module.ts","apps/api/src/modules/ai/ai.gateway.ts"]} -->

# AI 공개 연결 지점

## 목적

업무 서버가 AI 내부 구현을 몰라도 기존 작업 서비스를 사용할 수 있게 합니다.

## 현재 가능한 것

Gateway가 OCR 접수/조회와 답장 전후 분석 접수/조회를 기존 서비스에 위임합니다. 원래 입력 검증과 소유권·버전 검사를 유지합니다.

## 아직 안 되는 것

직원 계정에서 기존 principal로의 매핑과 편지 업무 엔티티 연결은 아직 없습니다.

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
