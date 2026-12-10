# 2026-12-10 깃허브 제출용 저장소 구조 정리 및 README 개편

## 변경 요약

- **루트 `README.md` 개편**: 외부 리뷰어가 프로젝트 목적, 역할별 업무 흐름(Mermaid), 시스템 아키텍처(Mermaid), 기술 스택, 핵심 구현 기술(온디바이스 ML 촬영·암호화 보관, 하이브리드 OCR·문장 번호 근거 검증, 온기 기준 고위험군 분석·`pgvector` RAG, 모듈 경계 자동 검증), 배포 링크, 저장소 구조, 실행 방법, 팀 정보를 한눈에 이해할 수 있도록 재구성했습니다.
- **실행 명령 설명 정합성 보정**: `README.md`와 `docs/START_HERE.md`에서 `npm run dev`(공유 MVP 모드, 로컬 Worker 기본 비활성화)와 Mock 모드(`node scripts/dev.mjs dashboard` / `?backend=mock`) 설명이 서로 충돌하던 부분을 실제 `scripts/dev.mjs` 동작과 일치시켰습니다.
- **문서 인덱스 및 GitHub 템플릿 추가**:
  - `docs/README.md`를 추가해 `docs/` 진입 시 역할별 문서 목차를 바로 탐색할 수 있도록 정리했습니다.
  - `.github/ISSUE_TEMPLATE/`에 버그 제보(`bug_report.md`), 기능 제안(`feature_request.md`), `config.yml`을 추가했습니다.
- **미참조 잔여 파일 정리**: 최종 56건 시드(`data/rag/risk-knowledge-seed.json`)에 이미 포함되어 코드·테스트 어디에서도 참조하지 않는 분할 초안 `data/rag/part1.json` ~ `part4.json`을 삭제하고, Git 미추적 빈 로컬 폴더(`apps/api/src/modules 2/`, `packages/contracts 2/`)를 정리했습니다.

## 사이드이팩트 확인

- `apps/`, `packages/`, `package.json`, `vercel.json`, `railway.json`, `supabase/migrations/` 등 런타임 코드와 배포 설정은 수정하지 않았습니다.
- `data/rag/part1~4.json` 삭제 전 저장소 전체 검색으로 참조 0건 및 46건 전원이 `risk-knowledge-seed.json`에 포함됨을 확인했습니다.
- 배포 주소 중 우체부 경로는 `vercel.json` 및 `apps/dashboard/src/app/router.ts`의 공식 경로(`/dashboard/postman`) 기준으로 기재했습니다.

## 검증 방법

- `npm run format` 및 `npm run finish` (OpenAPI·문서·타입 동기화, 배포 설정 검사, 모듈 경계 AST 검사, 타입체크, 전체 단위·통합 테스트, 로컬 가이드 링크 검사, 프로덕션 빌드, 포맷 검사)
- `npm run docs:coverage:strict`
- 실제 원격 push·배포·외부 OCR/AI 호출은 실행하지 않았습니다.
