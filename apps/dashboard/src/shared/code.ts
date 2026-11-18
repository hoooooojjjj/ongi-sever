/** 목록에서 코드 앞 네 글자만 표시한다. 실제 식별자는 그대로 사용한다. */
export function shortCode(code: string): string {
  return code.length > 4 ? `${code.slice(0, 4)}…` : code;
}
