# Vercel 새로고침 404 수정

실제 배포에 읽기 전용 HTTP 요청으로 `/dashboard`·`/dashboard/postman`·`/dashboard/upload`는 200, `/dashboard/`·`/dashboard/postman/`는 Vercel NOT_FOUND 404임을 확인했다. `/`의 기존 리다이렉트도 `/dashboard/`로 향했다. 해시 라우터는 앱 내 이동 중 이를 숨겼지만 브라우저 새로고침은 슬래시 포함 경로를 서버에 요청해 실패했다.

vercel.json에 trailingSlash=false를 명시하고 역할 진입 리다이렉트의 대상에서도 끝 슬래시를 제거했다. 기존 dashboard 한정 SPA rewrite와 Vercel의 base=/·통합 서버의 base=/dashboard/ 계약을 유지한다. 환경변수·DB·API 변경은 없다.

전체 필수 검사를 실행한다. Vercel Edge의 정규화 동작은 배포 후 실제 URL에서 다시 검증해야 하며 이번 작업에서 원격 배포는 실행하지 않는다.
