# 온기

손편지 업무를 보조하는 대시보드와 OCR·AI 분석 서버의 모노레포입니다. **대시보드는 개발 시작 환경만 준비되어 있으며 실제 직원 로그인·편지 업무 화면은 아직 없습니다.** 저장형 AI 분석은 운영 가이드 등록 전 차단 상태이며, 별도 임시 답장 필요성·고위험 테스트 API를 명시적으로 켜서 결과를 저장하지 않고 시험할 수 있습니다.

## 대시보드 담당: 바로 시작하기

Node.js 22.12 이상과 npm을 설치하고 저장소 루트에서 실행하세요.

```bash
npm ci
npm run dev:dashboard
```

[개발 시작 화면](http://localhost:5173/dashboard/)을 엽니다. 화면에서 처음 시작하기·기능 현황·Codex 요청 예시를 읽을 수 있습니다. 기본 모드는 키 없이 실행되고 외부 DB·유료 AI를 호출하지 않습니다. 종료는 실행한 터미널에서 `Ctrl+C`입니다.

## 문서 읽는 순서

1. [처음 실행·어디를 수정하는지](docs/START_HERE.md)
2. [기능별 현재 상태](docs/generated/FEATURES.md)
3. [Codex 요청 예시](docs/CODEX_PROMPTS.md)
4. [브랜치·PR·문서 갱신](docs/WORKFLOW.md)
5. [구조·담당 영역·DB·인증 경계](docs/ARCHITECTURE.md)

## AI 담당·공통 명령

| 명령                                 | 동작                                               |
| ------------------------------------ | -------------------------------------------------- |
| `npm run dev:api` 또는 `npm run dev` | 기존 전체 서버. 루트 `.env`와 Supabase 필요        |
| `npm run dev:full`                   | React와 전체 서버 동시 실행. 실제 Worker 동작 가능 |
| `npm run dev:ocr`                    | 기존 OCR 단독 테스트 서버. OCR 설정 필요           |
| `npm run finish`                     | 문서·공유 타입 갱신 후 전체 검사                   |
| `npm run doctor`                     | Node·설치·포트 상태 확인. 비밀값 출력 없음         |
| `npm run build` 후 `npm start`       | 한 NestJS 서버에서 API와 `/dashboard/` 제공        |

AI 서버 기본 포트는 3000이며 `PORT`로 변경할 수 있습니다. 기본 대시보드 개발은 API 3100·React 5173입니다. [전체 서버 설정](docs/SERVER_GUIDE.md), [OCR 모듈](docs/OCR_MODULE.md), [분석 API](docs/ANALYSIS_API.md), [Swagger](http://localhost:3000/docs)를 참고하세요.

기존 `fixtures`, `cleanup`, `eval:*`, `openapi`, `test:ocr`, `test:analysis` 명령은 저장소 루트에서 계속 사용합니다. 기존 `.env`·`fixtures`·`evaluation/private`·SQL 이력은 이동하지 않았습니다.

**원칙:** 사람인 직원이 최종 판단합니다. AI는 자동 폐기·승인·발송하거나 답장을 대필하지 않습니다. 키·편지·평가 자료는 공개 Git이나 화면 코드에 넣지 않습니다.
