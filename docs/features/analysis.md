<!-- feature: {"id":"analysis","title":"편지 분석 접수·조회","owner":"AI","status":"구현됨","paths":["apps/api/src/modules/ai/analysis/"]} -->

# 편지 분석 접수·조회

## 목적

답장 전 위험/답장 필요성, 답장 후 재작성 검수를 독립 작업으로 관리합니다.

## 현재 가능한 것

접수·조회·입력 버전 검증·독립 결과·재시도 기반이 있습니다. 기본 분석기는 미등록이므로 GUIDELINE_NOT_CONFIGURED/blocked를 반환합니다.

## 아직 안 되는 것

실제 운영 가이드와 분석 모델은 연결하지 않았습니다. 정상·폐기·통과·신뢰도 수치를 실제 판정으로 반환하지 않습니다.

## 관련 코드·API

- `apps/api/src/modules/ai/analysis/`
- 기존 `/v1/analysis/pre-reply`, `/v1/analysis/post-reply`, 작업 조회. [분석 API](../ANALYSIS_API.md).

## 검증 방법

npm run test:analysis. blocked/null 결과, 소유권·버전·부분 실패·재시도를 합성 데이터로 검증합니다.

## 다음 작업

승인된 가이드라인·버전·판정 기준을 받은 뒤 실제 분석기를 별도 구현·평가합니다.
