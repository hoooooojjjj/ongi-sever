<!-- feature: {"id":"reply-review","title":"답장 목록·직원 검수","owner":"대시보드","status":"예정","paths":["apps/dashboard/src/features/reply-review/","apps/api/src/modules/dashboard/reply-review/"]} -->

# 답장 목록·직원 검수

## 목적

직원이 원 사연과 답장을 함께 읽고 재작성 또는 통과를 결정합니다.

## 현재 가능한 것

화면·업무 API를 넣을 폴더와 개발 안내만 준비되어 있습니다.

## 아직 안 되는 것

답장 목록·원 편지 연결·피드백·검수 확정·발송 상태 기록은 모두 미구현입니다. 와이어프레임의 %와 RAG 사례는 실제 데이터가 아닙니다.

## 관련 코드·API

- `apps/dashboard/src/features/reply-review/`
- `apps/api/src/modules/dashboard/reply-review/`

## 검증 방법

구현 후 원 편지·답장·버전·직원 권한·피드백 저장·과거 분석 무효화를 검증합니다. 현재 업무 동작 검증은 없습니다.

## 다음 작업

합성 답장 목록 UI부터 시작하고 실제 데이터 연결 전 인증과 편지/답장 관계를 구현합니다.
