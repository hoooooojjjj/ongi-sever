import type { Letter, Reply, ReviewConfirmation } from "./model";
import { categories } from "./model";
import { needsDirectReview } from "./processing-model";

// Completeness checks for the demo UI, not operating safety/probability thresholds.
export const quickReviewRequirements = {
  requireText: true,
  requireLetterEvidence: true,
  requireReplyReference: true,
} as const;
export function letterReviewReady(l: Letter) {
  return (
    l.status === "pending" &&
    (!!l.reviewPreference ||
      !!l.reviewResumedAt ||
      l.processing.aiStatus === "completed" ||
      needsDirectReview(l.processing))
  );
}
export function replyReviewReady(r: Reply) {
  return (
    r.status === "review" &&
    (!!r.reviewPreference ||
      r.processing.aiStatus === "completed" ||
      needsDirectReview(r.processing))
  );
}
function technicalReasons(item: Letter | Reply) {
  const reasons: string[] = [];
  if (!["completed", "skipped"].includes(item.processing.ocrStatus))
    reasons.push(
      item.processing.ocrStatus === "unreadable"
        ? "판독 불가 · 직원 직접 확인"
        : item.processing.ocrStatus === "failed"
          ? "OCR 실패 · 직원 직접 확인"
          : "OCR 미완료",
    );
  if (item.processing.aiStatus !== "completed")
    reasons.push(
      item.processing.aiStatus === "failed" ? "AI 분석 실패" : "AI 분석 미완료",
    );
  if (item.reviewPreference) reasons.push("직원이 정밀 검토로 지정");
  if (item.processing.error?.trim()) reasons.push("분석 오류 확인 필요");
  if ("version" in item && item.version !== item.processing.inputVersion)
    reasons.push("분석 대상 버전 불일치");
  if (
    quickReviewRequirements.requireText &&
    (typeof item.text !== "string" || !item.text.trim())
  )
    reasons.push("추출 텍스트 미제공");
  if (!Array.isArray(item.pages) || !item.pages.length)
    reasons.push("사본 미제공");
  return reasons;
}
export function quickLetterReasons(l: Letter) {
  const reasons = technicalReasons(l);
  if (l.status !== "pending" || l.decision) reasons.push("직원 검토 대기 아님");
  if (l.analysis.kind !== "normal")
    reasons.push(
      l.analysis.kind === "risk" ? "고위험 의심" : "AI 일반 추천 아님",
    );
  if (l.analysis.necessity !== "needed") reasons.push("답장 필요성 추가 확인");
  if (
    !Array.isArray(l.analysis.riskSignals) ||
    l.analysis.riskSignals.length ||
    (l.riskSignal && l.riskSignal !== "없음")
  )
    reasons.push("위험 신호 확인 필요");
  if (!categories.includes(l.category)) reasons.push("카테고리 확인 필요");
  if (
    quickReviewRequirements.requireLetterEvidence &&
    (!Array.isArray(l.analysis.evidence) ||
      !l.analysis.evidence.some((e) => typeof e === "string" && e.trim()))
  )
    reasons.push("판단 근거 미제공");
  return reasons;
}
export function quickReplyReasons(r: Reply) {
  const reasons = technicalReasons(r);
  if (r.status !== "review") reasons.push("직원 검수 대기 아님");
  if (r.recommendation !== "pass")
    reasons.push(
      r.recommendation === "rewrite" ? "재작성 검토 추천" : "AI 통과 추천 아님",
    );
  if (!Array.isArray(r.issues)) reasons.push("가이드라인 결과 미제공");
  else if (r.issues.length) reasons.push("가이드라인 미충족 항목 있음");
  if (
    quickReviewRequirements.requireReplyReference &&
    !r.rag?.trim() &&
    (!Array.isArray(r.evidence) ||
      !r.evidence.some((e) => typeof e === "string" && e.trim()))
  )
    reasons.push("판단 참고 근거 미제공");
  return reasons;
}
export const canQuickLetter = (l: Letter) => quickLetterReasons(l).length === 0;
export const canQuickReply = (r: Reply) => quickReplyReasons(r).length === 0;
/** Local result fingerprint. API integration should use server-issued input/result versions. */
export function reviewStamp(item: Letter | Reply) {
  if (item.reviewToken) return item.reviewToken;
  return JSON.stringify({
    id: item.id,
    job: item.processing,
    pages: item.pages.map((p) => p.id),
    text: item.text,
    preference: item.reviewPreference,
    result:
      "analysis" in item
        ? [item.analysis, item.category, item.riskSignal, item.reviewResumedAt]
        : [
            item.version,
            item.recommendation,
            item.issues,
            item.evidence,
            item.rag,
          ],
    status: item.status,
  });
}
export function reviewConfirmed(
  item: Letter | Reply,
  confirmation: ReviewConfirmation | undefined,
) {
  return (
    confirmation?.confirmed === true && confirmation.stamp === reviewStamp(item)
  );
}
