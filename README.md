# 온기

손편지 업무를 보조하는 대시보드와 OCR·AI 분석 서버의 모노레포입니다. 기본 개발 모드는 합성 데이터로 봉사자 → 직원 → 우체부 → 직원 업무 흐름을 확인합니다. 실제 업무 저장·OCR·임시 분석은 별도 공유 MVP 모드에서 연결하며, 이 모드에는 인증이 적용되지 않습니다. 저장형 AI 분석은 운영 가이드 등록 전 차단 상태이며, 별도 임시 답장 필요성·고위험 테스트 API를 명시적으로 켜서 결과를 저장하지 않고 시험할 수 있습니다.

## 대시보드 담당: 바로 시작하기

Node.js 22.12 이상과 npm을 설치하고 저장소 루트에서 실행하세요.

```bash
npm ci
npm run dev
```

[직원 대시보드](http://localhost:5173/dashboard/)를 엽니다. 역할별 주소로 [봉사자](http://localhost:5173/dashboard/upload/)·[직원](http://localhost:5173/dashboard/)·[우체부](http://localhost:5173/dashboard/postman/) 업무 화면을 각각 열어 합성 편지와 답장 흐름을 확인합니다(개발 서버의 `/upload`, `/postman` 별칭 지원). 기본 개발 모드의 상태는 현재 브라우저에 보관되며 초기화할 수 있습니다. 기본 모드는 키 없이 실행되고 외부 DB·유료 AI를 호출하지 않습니다. 종료는 실행한 터미널에서 `Ctrl+C`입니다. PowerShell 실행 정책에 막히면 `npm.cmd`를 사용합니다.

동일 브라우저·출처 탭에서만 개발 데이터를 공유하며 직원의 불러오기 버튼은 이미 제출된 데이터를 조회합니다. 샘플 데이터 생성은 접힌 개발 도구에 있습니다. 봉사자(`/dashboard/upload/`, V-01~V-07)와 우체부(`/dashboard/postman/`, P-01~P-08)는 모바일 앱웹 레이어와 공통 웹 내장 카메라 촬영을 지원합니다. [역할별 업무 흐름](docs/features/role-data-flow.md), [모바일 웹 내장 카메라 촬영](docs/features/camera-capture.md), [우체부 모바일 앱](docs/features/postman-mobile.md)을 참고하세요.

## 문서 읽는 순서

1. [처음 실행·어디를 수정하는지](docs/START_HERE.md)
2. [기능별 현재 상태](docs/generated/FEATURES.md)
3. [Codex 요청 예시](docs/CODEX_PROMPTS.md)
4. [브랜치·PR·문서 갱신](docs/WORKFLOW.md)
5. [구조·담당 영역·DB·인증 경계](docs/ARCHITECTURE.md)

## AI 담당·공통 명령

| 명령                              | 동작                                                          |
| --------------------------------- | ------------------------------------------------------------- |
| `npm run dev` (`npm run dev:mvp`) | React(`5173`)와 전체 서버(`3000`)를 공유 MVP 모드로 동시 실행 |
| `npm run dev:api`                 | 기존 전체 서버 단독 실행. 루트 `.env`와 Supabase 필요         |
| `npm run dev:full`                | React와 전체 서버 동시 실행. 실제 Worker 동작 가능            |
| `npm run dev:ocr`                 | 기존 OCR 단독 테스트 서버. OCR 설정 필요                      |
| `npm run finish`                  | 문서·공유 타입 갱신 후 전체 검사                              |
| `npm run doctor`                  | Node·설치·포트 상태 확인. 비밀값 출력 없음                    |
| `npm run build` 후 `npm start`    | 한 NestJS 서버에서 API와 `/dashboard/` 제공                   |

AI 서버 기본 포트는 3000이며 `PORT`로 변경할 수 있습니다. 기본 대시보드 개발은 API 3100·React 5173입니다. [전체 서버 설정](docs/SERVER_GUIDE.md), [OCR 모듈](docs/OCR_MODULE.md), [분석 API](docs/ANALYSIS_API.md), [Swagger](http://localhost:3000/docs)를 참고하세요.

기존 `fixtures`, `cleanup`, `eval:*`, `openapi`, `test:ocr`, `test:analysis` 명령은 저장소 루트에서 계속 사용합니다. 기존 `.env`·`fixtures`·`evaluation/private`·SQL 이력은 이동하지 않았습니다.

**원칙:** 사람인 직원이 최종 판단합니다. AI는 자동 폐기·승인·발송하거나 답장을 대필하지 않습니다. 키·편지·평가 자료는 공개 Git이나 화면 코드에 넣지 않습니다.

기본 업무 흐름에도 같은 정책을 적용합니다. 답장 불필요 추천은 직원 검토 대기에 남고, 7일 경과는 검토 기한 표시만 바꿉니다. 일반 확정 편지는 우체부가 선택하는 즉시 사본과 답장 등록을 제공합니다. 직원 선택 현황은 조회 전용이며, 고위험군 담당자 결정은 회의에서 유지합니다. 현재 업무 흐름과 정책은 [역할별 편지 처리 안내](docs/features/letter-prototype.md)에 정리했습니다.

편지와 답장은 접수 직후 대시보드에 나타나며, 합성 OCR·AI 결과가 비동기로 도착합니다. 목록·상세·집계가 자동 갱신되고 실패·판독 불가·재시도를 시연할 수 있습니다. 실제 AI/OCR/DB를 연결하지 않는 [비동기 처리 설명](docs/features/async-processing.md)을 참고하세요.

직원 메뉴는 고민 편지 접수·분류(접수·검토·보류·우체부 전달), 고위험군 회의, 답장 접수·검수(접수·검수 대기·수정/반려·발송 대기 기록)로 구분됩니다. 목록은 업무별 통계와 검색/상태/정렬만 우선 보여주며 세부 필터와 시연 도구는 접을 수 있습니다. [업무 분리와 시연 방법](docs/features/staff-workflows.md)을 참고하세요. AI 완료는 직원 확정이 아니며 보류는 명시적으로 해제해야 합니다.

## 실제 공유 MVP 테스트

[설정·보관·전체 흐름](docs/MVP_BACKEND.md)을 먼저 읽고 테스트 DB 마이그레이션과 비공개 업무 버킷을 준비하세요. `npm run dev`(또는 `npm run dev:mvp`)는 인증 없는 공유 업무 서버/화면을 사용하며 사진 업로드 시 실제 OCR·AI 비용이 발생할 수 있습니다. 업무 자료는 자동 삭제하지 않습니다.

배포 준비와 계정에서 직접 할 일은 [최초 배포 체크리스트](docs/DEPLOYMENT_TOMORROW.md)에 있습니다.
