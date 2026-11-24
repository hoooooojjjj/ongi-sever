# 2026-11-24 모바일 카메라·봉사자·우체부 기능 문서 전수 점검 및 정비

## 달라진 점

- **우체부 모바일 앱 전용 기능 문서 신설 (`docs/features/postman-mobile.md`)**:
  - `apps/dashboard/src/features/postman/` 전체(P-01~P-08, 수정 요청 사유·정렬, P-05 Figma 가이드라인, P-06/P-06-2 공통 카메라 직결, P-07 3열 그리드·장 탭 크게 보기/다시 찍기, 암호화 IndexedDB 임시 저장, P-08 축하 애니메이션·수거일 요약, 14일 미열람 자동 포기)를 독립 기능 문서로 등록해 `docs/generated/FEATURES.md`에서 바로 확인할 수 있게 했습니다.
- **카메라 기능 문서 최신화 (`docs/features/camera-capture.md`)**:
  - 이미 구현된 `scanic` 원근 보정 크롭(`detectAndExtractDocument`)을 "아직 안 되는 것"에서 제거하고 "현재 가능한 것"으로 정정했습니다.
  - 실제 코드 기준 임계치(여백 1.5%, 면적 14%~90%, 10% 안쪽 ROI 선명도 라이브 30/정지 22, 움직임 15/20, 그림자 95, `AUTO_SHUTTER_STREAK = 3`), `existingPhotos`(P-06-2 장 추가)·`retakePageNumber`(단건 다시 찍기)·선택적 `itemIndex`, 누락돼 있던 봉사자 화면 컴포넌트 5종(`VolunteerReviewList`, `VolunteerSendingView`, `VolunteerCompleteView`, `draftStorage`, `format`) 및 테스트 20건을 반영했습니다.
- **기존 문서의 구버전·상충 설명 일괄 정리**:
  - `docs/features/role-data-flow.md`: "편지 확인·선택 모달"·"실제 카메라 미추가"·"원근 보정 미구현"·localStorage 전용 초안 설명을 최신 상태(P-02 전체 화면, 웹 내장 카메라, 암호화 IndexedDB 초안, `openLetter` 계약)로 갱신하고, 중복 경로를 `postman-mobile.md` / `camera-capture.md`로 위임했습니다.
  - `docs/features/letter-prototype.md`: "카메라·이미지 품질 분석 없음", 구 버튼명(`이 편지에 답장할게요` → `내 답장함에 담기`), 구 테스트 건수(`83개` → `114개`)를 최신화했습니다.
  - `docs/features/mvp-backend.md` & `docs/MVP_BACKEND.md`: "촬영 UX 없음" 문구 제거, 누락된 SQL 마이그레이션(`202611180002`, `202611180003`), 4번째 우체부(`시연 우체부 라`), `openLetter` 명령·14일 미열람 자동 포기, API 모드 암호화 IndexedDB 임시 보관 설명을 추가했습니다.
  - `docs/features/async-processing.md`: 백엔드 미연결 항목에서 클라이언트 구현 완료된 "카메라" 문구를 정리했습니다.
  - `README.md` & `docs/START_HERE.md`: 제거된 "상단 역할 선택" 표현을 역할별 진입 경로로 정정하고, `shared/camera`·`features/volunteer`·`features/postman` 수정 위치와 모바일 HTTPS 카메라 접속 안내를 추가했습니다.

## 검증

- `npm run format && npm run docs:sync && npm run deploy:config:check && npm run architecture:check && npm run docs:check && npm run docs:coverage:strict && npm run format:check` 전체 통과
- `node --import tsx --test test/tooling.test.mjs`: 문서 커버리지·로컬 가이드 링크·경계 검사 테스트 통과
- 이번 작업은 문서 정비 전용이며 소스 코드나 서버 API 동작은 변경하지 않았습니다.

## 미완료 사항

- 기존 브라우저 E2E 스크립트(`apps/dashboard/test/browser-*.mjs`)의 새 우체부 UI 셀렉터 정렬은 별도 코드 작업으로 진행 예정입니다.
