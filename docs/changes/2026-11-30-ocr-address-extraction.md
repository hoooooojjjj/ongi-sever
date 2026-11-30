# 2026-11-30 Gemini OCR 회신 주소·우편번호 추출 및 표시 인덱스 연동

## 변경 요약

- **Gemini 2차 OCR 주소 추출**: `gemini.client.ts`(`faithful-handwriting-contact-v4`)와 `combined.provider.ts`에서 원본 이미지와 CLOVA 초안을 함께 확인해 `senderAddress`, `senderPostalCode`를 추출·정규화합니다. 추출된 주소·우편번호는 전사문(`text`) 맨 뒤에도 중복 없이 유지됩니다.
- **표시 인덱스(`W-`/`R-`) 및 UUID 1:1 연결**: `MvpWorker`가 고민 편지 이미지 OCR 완료 시 `senderAddress`, `senderPostalCode`, `addressStatus`, `displayIndex`를 `letter.id` 레코드에 함께 저장합니다.
  - 주소+우편번호: `서울 마포구 성미산로 12(04915)` / `W-서울마포구성미산로12-04915-YYMMDD·HHmm` (답장 `R-...`)
  - 주소만 있음: `서울 마포구 성미산로 12` / `W-서울마포구성미산로12-YYMMDD·HHmm`
  - 주소 미기재(실제 OCR 완료 건): `주소 미기재` / `W-주소미기재-{UUID앞4자리}-YYMMDD·HHmm`
- **주소 미기재 → 폐기 추천**: 고민 편지 이미지 OCR이 정상 완료되었으나 주소가 없으면 `analysis.necessity = "unnecessary"` 및 (고위험 의심이 아닌 경우) `analysis.kind = "unnecessary"`(폐기 추천)로 연결합니다. 고위험 의심과 동시 발생 시 `risk`를 유지하고 상세 화면에 `"회신 주소 미기재"` 안내를 함께 표시합니다.
- **제외 범위 및 하위 호환**: 우체부 답장·임시 텍스트·OCR 판독불가/실패 건은 제외하며, 기존 시연용 mock 데이터(`addressStatus` 미설정)는 기존 가상 주소 fallback을 유지합니다.

## 검증 방법

- `npm run finish` (타입체크, 문서/OpenAPI/contracts 동기화, 빌드, 전체 API·대시보드 단위/통합 테스트)
- 실제 외부 OCR/AI 호출이나 원격 DB 적용은 실행하지 않았으며, 합성(mock) 공급자 기반 테스트로 검증했습니다.
