# W-03 폴더 상세 · 편지 목록 Figma 디자인 및 개발 노트 반영

## 달라지는 점

- **Figma W-03 (#931:335) 레이아웃 및 디자인 토큰 100% 반영 (`FolderLettersList.tsx`)**:
  - 상단 경로 탐색(Breadcrumb): `고민 편지 분류  ›  YY.MM.DD.(요일).HH:MM.지역` 경로 탐색과 접수 폴더 목록 복귀 클릭 지원.
  - 헤더 타이틀 및 메타 칩: 볼드 폴더명 타이틀, 지역 칩(`서울`), 전체 통수 칩(`18통`), 접수 일시 칩(`접수 11.11 10:42`), 일반 편지 자동 등록 D-day 및 일시 칩(`일반 편지 자동 등록 D-6 · 11.18(수) 10:42`).
  - 4대 필터 탭 (Pill Tabs): 전체, 우선 검토(활성 시 어두운 배경 `#1A1A1A`), 일반, AI 자동 폐기(읽기 전용 모드).
  - 우측 정렬 드롭다운: 우선 검토 먼저, 최신 접수 순, 편지 코드 순 지원.
  - 일괄 처리 바 (Bulk Action Bar): 편지 선택 시 노란색 바(`10px 16px`, `#FFF6C7`)에 체크 아이콘 및 선택 통수 표시, `회의 안건으로` 아웃라인 버튼 및 `일반 편지로 확정 · 우체부 앱 등록` 노란 버튼 제공.
  - 고위험 의심 편지 확정 확인 모달: 고위험 의심 편지를 '일반 편지'로 개별 변경하거나 일괄 확정할 때 확인 모달을 띄워 직원의 명시적 확인 후 우체부 앱 등록 진행.
  - 편지 테이블 컬럼:
    - 체크박스: 전체 선택 및 개별 선택 (AI 자동 폐기 탭에서는 비활성화 spacer 표시).
    - 코드: 볼드 편지 코드 (`#A-0231`). 행 클릭 시 편지 상세(W-04 AI 분석 또는 W-05 직접 판독)로 이동.
    - 카테고리: 회색 알약 칩 (판독 불가는 `—`).
    - AI 판단 · 신뢰도: 고위험 의심 칩(`● 고위험 의심 82%` 등), 판독 불가 점선 칩(`판독 불가 · 직접 확인`), 일반 편지 텍스트(`일반`), 자동 폐기(`답장 미충족`).
    - 근거 요약: AI 판정 요약 및 인용구(`“아무것도 하고 싶지 않아요” 외 1` 등).
    - 상태: 고위험/판독 불가 미검수(`검토 필요`), 일반 미검수(`자동 등록 D-6`), 직원 확정 완료(`직원 확정 · 등록됨`), 회의 안건 지정(`회의 안건`), 폐기(`폐기됨`).
    - 분류: AI 자동 폐기 탭에서는 `원본 보기` 버튼(읽기 전용), 일반 탭에서는 드롭다운(`일반 편지 (우체부 앱 즉시 등록)`, `회의 안건 (앱 미등록)`, `폐기`).
- **AI 분석 테스트 API 및 신뢰도 응답 스키마 정비**:
  - `apps/api/src/modules/ai/analysis/analysis.types.ts`: `confidence` 스키마를 `z.number().int().min(0).max(100).nullable().default(null)`로 확장하여 테스트 신뢰도 수치 응답 지원.
  - `apps/api/src/modules/ai/analysis/risk.controller.ts`: Swagger API 스키마에 `confidence: { type: "number", nullable: true, example: 82 }` 반영.
  - `apps/api/src/modules/ai/analysis/analysis-test.service.ts`: 고위험 우선 검토 테스트 응답 시 UI 명세에 맞춘 임시 신뢰도 수치(`82`) 제공.
  - `apps/api/src/modules/dashboard/mvp/domain.ts` & `transitions.ts`: 모달을 통한 직원 확인(`manualReview: true`) 시 고위험 의심 편지도 직원의 판단으로 일반 편지 확정 가능하도록 일괄 처리 규칙 연동.

## 변경 이유·영향 영역

- Figma 디자인 명세(노드 `#931:335`)와 정보구조(IA) 및 개발 노트를 충실히 구현하여 접수 폴더 목록에서 각 폴더 상세 진입 시 편지들을 직관적으로 검토하고 일괄/개별 분류할 수 있도록 지원합니다.
- 영향 파일:
  - `apps/api/src/modules/ai/analysis/analysis.types.ts`
  - `apps/api/src/modules/ai/analysis/risk.controller.ts`
  - `apps/api/src/modules/ai/analysis/analysis-test.service.ts`
  - `apps/api/src/modules/dashboard/mvp/domain.ts`
  - `apps/dashboard/src/features/prototype/transitions.ts`
  - `apps/dashboard/src/features/incoming-letters/FolderLettersList.tsx` (신규)
  - `apps/dashboard/src/features/incoming-letters/IncomingLettersPage.tsx`
  - `apps/dashboard/src/app/styles.css`
  - `apps/dashboard/src/assets/icons/chevron-down.svg` (신규)
  - `apps/dashboard/src/assets/icons/check-icon.svg` (신규)
  - `apps/dashboard/test/intake-folders.test.ts`
  - `docs/features/incoming-letters.md`

## 검증

- `npm test`: 전체 172개 테스트 통과.
- `apps/dashboard/test/intake-folders.test.ts`: W-03 폴더 상세 탭 필터링, 일괄 분류, 고위험 의심 편지 확정 확인 요건 검증 통과.
- `npm run docs:sync` 및 `npm run finish`를 통한 문서·타입·아키텍처 무결성 검증.

## 미완료·후속 작업

- W-04 (고민 편지 상세 · AI 분석) 및 W-05 (판독 불가 편지 상세) 화면의 Figma 디자인 반영.
