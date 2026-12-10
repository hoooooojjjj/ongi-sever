# 온기채움 문서 안내

이 디렉터리는 아키텍처, API 계약, 공유 MVP 운영·배포, 기능별 명세 및 변경 이력을 담고 있습니다.

## 1. 시작 및 아키텍처

| 문서                                 | 설명                                                             |
| ------------------------------------ | ---------------------------------------------------------------- |
| [START_HERE.md](START_HERE.md)       | 개발 환경 실행, 담당 폴더 안내, 자주 발생하는 문제 해결          |
| [ARCHITECTURE.md](ARCHITECTURE.md)   | 모노레포 모듈 경계, `AiGateway` 단일 진입점, 인증·DB 소유권 원칙 |
| [WORKFLOW.md](WORKFLOW.md)           | 브랜치·PR 절차, `npm run finish` 검증, GitHub 보호 설정 안내     |
| [CODEX_PROMPTS.md](CODEX_PROMPTS.md) | 협업용 작업 요청 템플릿 예시                                     |

## 2. API · OCR · AI 분석

| 문서                                               | 설명                                                                        |
| -------------------------------------------------- | --------------------------------------------------------------------------- |
| [SERVER_GUIDE.md](SERVER_GUIDE.md)                 | 전체 NestJS 서버 구성 및 환경변수 개요                                      |
| [API.md](API.md)                                   | v1 API 인증(`X-API-Key`) 및 공통 응답 규약                                  |
| [OCR_MODULE.md](OCR_MODULE.md)                     | CLOVA OCR + Gemini 교차 보정 모듈과 단독 테스트 API                         |
| [ANALYSIS_API.md](ANALYSIS_API.md)                 | 고위험군(`risk`), 답장 필요성(`replyNecessity`), 재작성(`rewrite`) 분석 API |
| [generated/API_ROUTES.md](generated/API_ROUTES.md) | OpenAPI 스펙 기반 전체 HTTP 엔드포인트 목록 (자동 생성)                     |

## 3. 공유 MVP 및 배포

| 문서                                             | 설명                                                                     |
| ------------------------------------------------ | ------------------------------------------------------------------------ |
| [MVP_BACKEND.md](MVP_BACKEND.md)                 | 공유 MVP 업무 흐름, DB 테이블·버전 충돌 처리, 정리 명령 안내             |
| [DEPLOYMENT.md](DEPLOYMENT.md)                   | Vercel(프론트) + Railway(API/Worker) + Supabase 분리 배포 및 복구 가이드 |
| [DEPLOYMENT_ENV.md](DEPLOYMENT_ENV.md)           | 공개(`VITE_*`)·서버 전용 환경변수 계약 표                                |
| [DEPLOYMENT_TOMORROW.md](DEPLOYMENT_TOMORROW.md) | 최초 클라우드 배포 설정 체크리스트                                       |

## 4. 기능 현황 · 코드 맵 · 변경 이력

| 경로                                             | 설명                                                                 |
| ------------------------------------------------ | -------------------------------------------------------------------- |
| [generated/FEATURES.md](generated/FEATURES.md)   | 전체 16개 기능의 담당 영역 및 구현·검증 상태 요약 (자동 생성)        |
| [generated/WORKSPACE.md](generated/WORKSPACE.md) | 워크스페이스별 전체 소스 파일 목록 (자동 생성)                       |
| `docs/features/`                                 | 각 기능의 목적, 현재 가능한 것, 아직 안 되는 것, 검증 방법 상세 명세 |
| `docs/changes/`                                  | 날짜별 작업 변경 이유·검증·미완료 사항 기록                          |

## 5. 품질 평가 · 제품 기획 참고

| 문서 / 경로                                  | 설명                                                 |
| -------------------------------------------- | ---------------------------------------------------- |
| [EVALUATION.md](EVALUATION.md)               | 한국어 손편지 OCR 평가 절차 및 한계                  |
| [GEMINI_EVALUATION.md](GEMINI_EVALUATION.md) | Gemini 모델 평가 참고 문서                           |
| [VERIFICATION.md](VERIFICATION.md)           | 초기 검증 기록                                       |
| `docs/product/PRD_ANALYSIS.md`               | 사단법인 온기 서비스 맥락 및 제품 요구사항 분석      |
| `docs/uiux/`                                 | 초기 기획 단계 와이어프레임·정보구조(IA) 참고 이미지 |
