<!-- feature: {"id":"incoming-letters","title":"고민 편지 목록·분류","owner":"대시보드","status":"예정","paths":["apps/dashboard/src/features/incoming-letters/","apps/api/src/modules/dashboard/incoming-letters/"]} -->

# 고민 편지 목록·분류

## 목적

직원이 접수된 편지와 AI 추천 근거를 확인하고 분류를 결정합니다.

## 현재 가능한 것

화면·업무 API를 넣을 폴더와 개발 안내만 준비되어 있습니다.

## 아직 안 되는 것

목록·필터·원문·분류 확정·직원 결정 저장은 모두 미구현입니다. 위험 신호와 답장 불필요는 별개이며 AI가 최종 결정하지 않습니다.

## 관련 코드·API

- `apps/dashboard/src/features/incoming-letters/`
- `apps/api/src/modules/dashboard/incoming-letters/`

## 검증 방법

기능이 구현되면 로딩·빈 목록·오류·권한·직원 결정과 분석 버전의 일치 여부를 검증합니다. 현재 업무 동작 검증은 없습니다.

## 다음 작업

합성 목록 UI부터 시작하고 실제 데이터 연결 전에 직원 인증과 편지 엔티티를 구현합니다.
