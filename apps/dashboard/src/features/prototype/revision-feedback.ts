export const otherRevisionReason = "기타 (간단한 것)";

export function requiresRevisionMessage(issues: readonly string[]) {
  return issues.includes(otherRevisionReason);
}

/** Shared by the W-10 form and the repository's review command. */
export function revisionRequestError(
  _issues: readonly string[],
  message: string,
) {
  if (!message.trim()) return "우체부에게 전달할 수정 내용을 입력해 주세요.";
  return "";
}
