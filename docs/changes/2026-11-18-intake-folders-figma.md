# 접수 폴더 목록 Figma 디자인 및 개발 노트 반영

## 달라지는 점

- **Figma W-02 (#931:102) 레이아웃 및 디자인 토큰 100% 일치화**:
  - 상단 헤더: 타이틀(`고민 편지 분류`), 서브타이틀(`접수 폴더 N개 · 검수 대기 편지 N통`)과 우측 툴바(폴더·지역 검색창 220px, 지역 선택 드롭다운 120px, 정렬 선택 드롭다운 170px)를 줄바꿈 없는 한 줄(`flex-wrap: nowrap`, `gap: 12px`)로 수평 정렬.
  - 불필요한 '접수 폴더 / 편지 목록' 탭 제거: Figma 원본과 일치하도록 접수 폴더 목록 기본 뷰에서 탭 노출을 제거하고 KPI 카드 바로 아래 테이블을 직결.
  - 4대 KPI 카드: 우선 검토(노란색 강조 카드 `#FDD509`), 일반 편지, 회의 안건(논의 전), AI 자동 폐기(화살표 없는 밑줄 텍스트 '기록 보기' 모달 버튼).
  - 접수 폴더 목록 테이블:
    - 폴더 아이콘: 꽉 찬 노란색 사각형 대신 Figma 원본의 갈색 아웃라인 폴더 아이콘 SVG(`#8A5A00`) 적용.
    - 폴더명 포맷: Figma 스펙에 맞춘 깔끔한 볼드 제목 `YY.MM.DD.(요일).HH:MM.지역` (예: `26.11.05.(목).14:00.광주`) 단일 라인 표기 (지저분한 UUID 메타 텍스트 DOM 노출 제거).
    - 미열람 폴더 `NEW` 뱃지(Figma Tone=Dark 알약 스타일).
    - 우선 검토 열: `분석 중`(회색 칩), `N통`(빨간 칩 `#FDECEC`), `0`(회색 칩 `#F6F6F4`).
    - 일반 / 자동 폐기 열: 통 단위 생략 숫자 표기 및 분석 중/등록 완료 시 `—` 표시.
    - 자동 등록까지 열: D-0(빨간색 `#E5484D` 굵게), D-1~D-3(갈색 `#8A5A00` 굵게), D-4~D-7(일반 텍스트), 등록 완료 `—`.
    - 상태 열: 등록 완료(초록 칩), AI 분석 중(노란 칩), 검수 중(노란 칩), 우선 검토 완료(아웃라인 칩).
    - 행 하이라이트: 검수할 우선 검토 항목이 있는 미완료 행은 좌측 4px 노란색 바 및 연노랑 배경(`#FFFCF0`) 강조.
- **정렬 로직 고도화 (`folders.ts`)**:
  - 자동 등록 임박 순(`sort: "deadline"`): D-day 임박 순(`D-0 → D-7`), 등록 완료는 맨 아래, 같은 D-day인 경우 우선 검토 항목이 많은 순(`b.urgentCount - a.urgentCount`)으로 우선 정렬.
- **사이드바 배지 일치**:
  - 고민 편지 분류: `검토 N` (미분류 고위험 의심 + 판독 불가 수)
  - 회의 안건: `논의 전 N` (회의 안건 수)
  - 답장 검수: `확인 N` (판독 불가 + 재작성 검토 답장 수)
  - 0건일 때 배지 숨김.

## 변경 이유·영향 영역

- Figma 디자인 명세(노드 `#931:102`) 및 기획 개발 노트를 반영하여 접수 폴더 목록의 시각적 완성도와 사용성을 높였습니다.
- 영향 파일:
  - `apps/dashboard/src/app/styles.css`
  - `apps/dashboard/src/features/incoming-letters/IncomingLettersPage.tsx`
  - `apps/dashboard/src/features/incoming-letters/IntakeFoldersTable.tsx`
  - `apps/dashboard/src/features/incoming-letters/folders.ts`
  - `apps/dashboard/test/intake-folders.test.ts`

## 검증

- `npm test`: 전체 171개 테스트 통과 (단위 및 통합 검증 통과).
- `apps/dashboard/test/intake-folders.test.ts`:
  - 8개 테스트 통과: 자동 등록 임박순 정렬, 같은 D-day 시 우선 검토순 정렬, 등록 완료 행 최하단 배치, 날짜/시간/요일/지역 포맷팅 함수 검증, KPI 집계 검증 등.
- `npm run typecheck`, `npm run architecture:check`: TypeScript 및 모듈 경계 검사 무결성 확인.

## 미완료·후속 작업

- 편지 상세 뷰(LetterDetail) 및 답장 검수(ReplyReviewPage) 화면의 Figma 디자인 추가 반영.
