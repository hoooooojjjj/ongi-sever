# 공유 계약

브라우저와 서버가 공유하는 타입 전용 패키지다. 서버 구현·환경변수·외부 공급자 SDK를 가져오지 않는다.

generated/api.d.ts는 docs/openapi.json에서 생성하므로 직접 수정하지 않는다. API의 Swagger 정의를 수정하고 루트 npm run docs:sync를 실행한다. 공통 타입 변경은 프론트·서버 영향과 호환성을 기록한다.
