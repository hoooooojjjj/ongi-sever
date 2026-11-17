export const otherRevisionReason = "기타 (간단한 것)";

export function requiresRevisionMessage(issues: readonly string[]) {
  return issues.includes(otherRevisionReason);
}

/** Shared by the W-10 form and the repository's review command. */
export function revisionRequestError(
  issues: readonly string[],
  message: string,
) {
  if (!issues.length) return "수정 항목을 하나 이상 선택해 주세요.";
  if (requiresRevisionMessage(issues) && !message.trim())
    return "기타를 선택한 경우 구체적인 수정 내용을 추가 메시지에 입력해 주세요.";
  return "";
}
