# 2026-11-30 기본 개발 명령(`npm run dev`)을 MVP 모드로 통합

## 변경 요약

- `package.json`의 `dev` 스크립트를 `node scripts/dev.mjs mvp`로 변경해 `npm run dev`만 실행해도 공유 MVP 모드(`npm run dev:mvp`와 동일)로 프론트(`5173`)와 전체 백엔드(`3000`)가 함께 뜨도록 정리했습니다.
- 더 이상 사용하지 않는 `dev:dashboard` 스크립트를 `package.json`에서 제거했습니다.
- API 단독 실행은 기존 `npm run dev:api`, MVP 명시 별칭은 `npm run dev:mvp`로 계속 사용할 수 있습니다.
- `scripts/dev.mjs`의 API 포트 사전 검사를 `0.0.0.0` 기준으로 수정하고, `SIGINT`/`SIGTERM`/`SIGHUP` 종료 시 자식 프로세스 그룹(NestJS·Vite)이 완전히 종료될 때까지 대기 후 미종료 시 `SIGKILL`로 정리하도록 보완했습니다.
- `README.md`, `docs/START_HERE.md`, `docs/MVP_BACKEND.md`, `docs/features/platform.md`의 실행 명령 안내를 갱신했습니다.

## 검증 방법

- `npm run finish` (문서 동기화, 배포 설정 검사, 아키텍처 검사, 타입체크, 전체 테스트, 빌드, 문서 커버리지, 포맷 검사)
- 실제 외부 OCR/AI 호출·원격 DB 적용·배포는 실행하지 않았습니다.
