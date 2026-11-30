# 2026-11-30 편지 11개 표준 카테고리 통일 및 우체부 카테고리별 건수 표시

## 변경 요약

- **AI 표준 11개 카테고리 Enum 제한** (`apps/api/src/modules/ai/letter-categories.ts`, `gemini.client.ts`, `combined.provider.ts`, `necessity.analyzer.ts`, `segment.analyzer.ts`):
  - 11개 표준 카테고리(`학업 및 학교생활`, `진로 및 취업`, `직장 및 사회생활`, `건강`, `가족`, `연애 및 이별`, `친구 및 대인관계`, `감정 및 마음건강`, `경제 및 생활`, `상실·애도`, `기타`)를 정의하고, OCR(`faithful-handwriting-contact-v5`) 및 답장 필요성 분석(`necessity-sentence-category-v5`)의 JSON Schema와 프롬프트를 11개 Enum 중 1~3개 선택(어느 것도 해당되지 않으면 `["기타"]`)으로 통일했습니다.
  - 기존 레거시 카테고리(`학교`, `진로`, `관계`, `인간관계`)는 표준 카테고리로 자동 매핑됩니다.
- **MVP 백엔드 및 직원 상세 화면** (`domain.ts`, `worker.ts`, `model.ts`, `LetterReviewDetail.tsx`):
  - AI가 추출한 표준 카테고리를 `letter.category`와 `letter.keywords`에 동기화합니다.
  - 직원 상세 화면에서 11개 표준 카테고리 선택 칩을 제공하고, 기존 자유 입력(`+ 직접 입력`)도 그대로 유지했습니다.
  - `IntakeLetterOverview.tsx`에서 AI 분석 중인 편지의 카테고리 컬럼이 기본값 `기타` 대신 `—`로 표시되도록 수정했습니다.
- **우체부 웹앱(`/postman`) 카테고리별 건수 표시** (`summary.ts`, `PostmanPage.tsx`, `styles.css`):
  - `전체 N`과 함께 **현재 선택 가능한 고민 편지가 1통 이상 있는 카테고리만** `카테고리명 N` 형태로 컴팩트하게 표시합니다(0통 카테고리 숨김, 직원이 자유 입력한 라벨도 1통 이상이면 함께 노출).

## 검증 방법

- 대시보드·도구 단위 테스트, 타입체크, 빌드, 문서 동기화/커버리지, 포맷 검사 확인
- 실제 외부 Gemini 호출·원격 DB 적용은 실행하지 않았습니다.
