# 2026-12-10 깃허브 Public 공개 및 제출용 저장소 정비 · README 개편

## 변경 요약

- **루트 `README.md` 개편 (Tech for Impact 필수 10대 구성요소 완비)**:
  - 프로젝트 이름·한 줄 설명, 개요(문제 상황 → 해결 아이디어 → 핵심 가치 → AS-IS/TO-BE 기대 효과), 배포 링크 3종 및 시연 영상/발표 자료 링크 슬롯, 역할별 주요 기능·사용 플로우(Mermaid + 스크린샷 삽입 위치), 시스템 아키텍처(Mermaid) 및 4대 핵심 구현 기술, 기술 스택, 저장소 구조, 단계별 설치·실행 방법, 3단계 확장 방향 및 검증 지표, 팀 `온기종기` 역할 표, 협력기관(`사단법인 온기`)·참여 펠로우·멘토, 라이선스 및 오픈소스·폰트·아이콘 출처 명시를 모두 반영했습니다.
- **RAG 시드 데이터 및 `data/` 공개 저장소 완전 제외 (파트너 데이터 보호)**:
  - `data/rag/`를 `.gitignore`에 추가하고 `git rm --cached`로 Git 추적에서 제외해 공개 저장소에 `data/` 폴더가 포함되지 않도록 정리했습니다(사용자 로컬 시드 파일은 유지).
  - `apps/api/test/rag.test.ts`는 코드 내 인라인 합성 카드로 스키마·해시 검증을 수행하도록 변경했고, `scripts/rag-seed.ts`와 `docs/features/analysis.md`의 안내를 이에 맞게 갱신했습니다.
- **대용량 · 내부 전용 파일 정리 (방법 A: 최신 커밋 제거)**:
  - `docs/product/온기종기_최종기획서.pdf` (50.01 MB), `docs/product/PROJECT_INSTRUCTIONS.txt`, 초기 와이어프레임 `docs/uiux/*.png` (~5.0 MB) 및 구버전 RAG 분할 초안 `data/rag/part1~4.json`을 제거하고, `docs/product/PRD_ANALYSIS.md`, `docs/SERVER_GUIDE.md`, `docs/README.md`의 참조 문구를 정리했습니다.
  - Git 미추적 빈 로컬 폴더(`apps/api/src/modules 2/`, `packages/contracts 2/`)를 정리했습니다.
- **GitHub 셋팅 · 라이선스 · 문서 인덱스 보강**:
  - 루트 `LICENSE` (MIT License) 추가
  - `.github/ISSUE_TEMPLATE/` (`bug_report.md`, `feature_request.md`, `config.yml`) 추가
  - `docs/README.md` 문서 인덱스 추가 및 `docs/START_HERE.md` 실행 명령 정합성 보정

## 사이드이팩트 확인

- 런타임 서버(`apps/api/src`), 프론트엔드(`apps/dashboard/src`), 공유 계약(`packages/contracts`), 배포 설정(`vercel.json`, `railway.json`, `Dockerfile*`), DB 마이그레이션(`supabase/migrations/`)은 변경하지 않았습니다.
- 배포 서버는 `data/rag/risk-knowledge-seed.json`을 읽지 않고 이미 적재된 Supabase `risk_knowledge_chunks` 테이블만 조회하므로 운영 서비스에 영향이 없습니다.

## 검증 방법

- `npm run docs:sync`, `npm run deploy:config:check`, `npm run architecture:check`, `npm run typecheck`, `npm test`, `npm run build`, `npm run docs:check`, `npm run docs:coverage:strict`, `npm run format:check`
- 추적 파일 대상 민감정보·1MB 이상 대용량 파일·상대 링크 재스캔
- 실제 원격 push·배포·외부 OCR/AI 호출 및 과거 Git 이력 재작성은 실행하지 않았습니다.
