# 프론트엔드 업무 서비스와 Mock 구현 경계 정리

## 달라지는 점

UI 디자인·업무 흐름·저장 모델을 유지하며 화면의 업무 요청을 이름 있는 서비스 메서드로 통일합니다. 기존에는 업로드/접수만 서비스를 사용하고 분류·회의·선택·검수는 `useTask`에 내부 명령을 넘겼습니다. 이제 화면은 `PrototypeDataService`를 사용하고 `useTask`는 비동기 함수의 로딩/오류만 관리합니다. 저장소 복구와 시연/처리 제어도 같은 경계를 거칩니다.

## 변경 이유·영향 영역

- 신규 `features/prototype/service.ts`: Repository·내부 Command에 의존하지 않는 입력 타입과 snapshot/구독·업무·processing/recovery/demo 포트.
- 신규 `mock-service.ts`: 기존 Repository·Mock 처리 서비스·명령 변환 어댑터를 구성하는 기본 지점. `PrototypeProvider service={adapter}`로 대체 서비스를 주입할 수 있습니다.
- `data-service.ts`, `PrototypeContext.tsx`, `StorageRecovery.tsx`, `useIntake.ts`: 기존 Mock·공통 상태·오류 보호를 재사용하여 서비스로 캡슐화합니다. Repository·전이·비동기 Worker·마이그레이션 코드는 변경하지 않습니다.
- 기존 `app/App.tsx`, 분류/보류·회의·우체부·답장 검수·빠른 확인과 `shared/ui/ProcessingStatus.tsx`의 호출만 교체합니다. 기존 봉사자 업로드·상세·로그인·라우팅·스타일은 재사용합니다.
- 신규 `test/data-service.test.ts`, `browser-service-flow.mjs`: 서비스만 사용하는 전체 업무 여정·오류 보존·구독과 UI 경계 검사, 기존 브라우저 시연의 격리 실행.
- 관련 기능 문서와 생성 코드 위치 안내를 갱신합니다. [역할별 데이터 연결](../features/role-data-flow.md)에 교체 절차·서버 상태 매핑·미확정 계약을 기록합니다.

## 검증

- 신규 서비스 경계 4개를 포함한 프론트엔드 Mock 테스트 78개 통과. 서비스만 사용하는 업로드·접수·분석·보류/분류·회의·자율 선택·수정/재제출·반려/재선택·통과·재조회/복원, 처리 이벤트/재시도·시간 정책, 저장 오류 보호, UI 의존 경계를 검사했습니다. 메모리 저장소·가짜 시계·합성 데이터만 사용합니다.
- `node apps/dashboard/test/browser-service-flow.mjs` 통과. 새 임시 Chrome 프로필과 별도 포트의 Vite에서 기존 `browser-role-flow.mjs`, `browser-smoke.mjs`, `browser-quick-review.mjs`를 실행했습니다. 주소만 격리 포트로 치환하며 기존 기능/예외/외부 요청 검사는 유지했습니다. 세 역할의 업로드·분류·회의/재논의·잠금·답장·수정/재제출/반려·빠른 확인·새로고침·모바일 렌더링이 통과했습니다.
- `node apps/dashboard/test/browser-storage-recovery.mjs` 통과. 서비스로 연결한 복구 화면에서도 손상값/새로고침 보존·재조회·초기화 취소/확인·탭 동기화·접근 거부 복구를 확인했습니다. 두 브라우저 검증은 개인 탭·저장값을 사용하거나 초기화하지 않았으며 검증용 서버/브라우저만 종료했습니다. 런타임 예외·실제 API/외부 요청 없음.
- 전체 타입 검사·모듈 경계 검사, 별도 대시보드 Vite 빌드, 생성 문서 최신 상태·기능 문서/변경 기록 연결·변경 파일 형식·공백 검사 통과.
- `npm.cmd run finish`: 생성 문서/타입·모듈 경계·전체 타입 검사 통과 후 기존 루트 테스트 68개 중 67개 통과. 기존 `test/tooling.test.mjs:78`의 안내 HTML 검사 오류가 다시 발생했습니다. `scripts/guide.mjs:27`의 LF 전용 주석 제거와 기존 AI/공통 문서의 CRLF 차이이며 해당 스크립트·검사는 수정하지 않았습니다. 이후 루트 빌드/문서/전체 형식 단계는 중단되어 대시보드 빌드·문서·변경 파일 검사는 별도 실행했습니다. 루트 SQL/Worker 테스트는 로컬 PGlite·합성 공급자 응답이며 실제 운영 DB·AI/OCR 호출은 없습니다.
- 기존 루트 test/CI에 프론트엔드 Mock 테스트가 포함되지 않은 구성은 이번 범위에서 변경하지 않았고 별도 명령으로 검사했습니다.

## 미완료·후속 작업

실제 업무 API·인증·DB·OCR/AI·polling/SSE/WebSocket은 추가하지 않습니다. 서버 DTO/상태/버전·객체 권한·선택 잠금·이벤트/페이지 나눔은 백엔드 담당자와 협의해야 합니다. 시연 전용 초기화/합성 생성은 운영 API에 매핑하지 않습니다. 미전송 초안/시연 로그인·합성 콘텐츠 fixture는 기존 구조를 유지합니다. 공통 CI/실행 스크립트의 기존 CRLF 문제는 수정하지 않습니다. 브랜치·기존 작업·PNG를 보존하고 commit/push/reset을 실행하지 않습니다.
