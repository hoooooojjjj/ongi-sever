<!-- feature: {"id":"dashboard-foundation","title":"대시보드 개발 시작 환경","owner":"대시보드","status":"검증됨","paths":["apps/dashboard/","apps/api/src/dashboard-main.ts","apps/api/src/modules/dashboard/"]} -->

# 대시보드 개발 시작 환경

## 목적

비개발자 팀원이 화면 개발을 시작할 수 있는 환경을 제공합니다.

## 현재 가능한 것

React 시작 화면, 정적 API 연결 확인, 로컬 문서 링크, 개발용 NestJS 실행과 업무 경로 기본 차단을 제공합니다.

## 아직 안 되는 것

직원 로그인·계정·권한·편지 목록·저장·분류·답장 검수 업무는 없습니다. 연결됨은 AI/DB 준비 완료가 아닙니다.

## 관련 코드·API

- `apps/dashboard/`
- `apps/api/src/dashboard-main.ts`
- `apps/api/src/modules/dashboard/`
- `GET /v1/dashboard/status`: 공개 정적 연결 확인

## 검증 방법

npm run dev:dashboard로 실제 브라우저의 연결 상태·안내 링크·오류 로그를 확인했습니다. 자동 테스트에서 연결 확인·기본 차단·응답 오류·API 404와 SPA 분리를 확인했습니다. 운영 빌드의 화면·자산·상태 API도 임시 HTTP 서버에서 검증했습니다.

## 다음 작업

합성 데이터로 화면 하나씩 구현합니다. 실제 업무 API 연결 전 직원 인증·권한 정책과 구현이 필요합니다.
