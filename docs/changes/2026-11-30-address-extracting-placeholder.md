# 2026-11-30 주소 미추출 편지 표시를 `주소 추출 중..`으로 변경

## 변경 요약

- `apps/dashboard/src/features/meetings/meetingIndex.ts`에서 아직 회신 주소(`displayIndex`·`senderAddress`·`senderEmail`)가 없고 `addressStatus !== "missing"`인 편지에 가상 주소(`가상구 시연로`)를 생성하던 fallback을 제거하고, `주소 추출 중..`(인덱스 코드 `W-주소추출중-{ID앞4자리}-{수거시각}`, 답장 `R-주소추출중-...`)을 표시하도록 변경했습니다.
- 관련 단위 테스트(`meeting-index.test.ts`, `reply-figma.test.ts`) 및 브라우저 시나리오 테스트(`browser-figma-list-entrypoints.mjs`, `browser-meeting-list.mjs`, `browser-w04-detail.mjs`)를 갱신했습니다.

## 검증 방법

- 대시보드 단위 테스트(`apps/dashboard/test/*.test.ts`), 타입체크, 빌드, 문서 동기화/커버리지, 포맷 검사 확인
- 실제 외부 OCR/AI 호출·원격 DB 적용은 실행하지 않았습니다.
