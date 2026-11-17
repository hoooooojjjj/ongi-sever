import type { DemoState, Letter, LetterStatus } from "./model";
const selectionActions = ["배정 신청", "우체부 선택"];
const validTime = (value: string | undefined) =>
  typeof value === "string" && Number.isFinite(Date.parse(value));
export function knownSelectionTime(l: Letter) {
  if (!Array.isArray(l.history)) return undefined;
  const selection = [...l.history]
    .reverse()
    .find((h) => selectionActions.includes(h.action));
  return [l.selectedAt, selection?.at].find(validTime);
}
/** Conservative repair of the retired approval queue, without touching replies. */
export function inspectPendingSelection(
  state: DemoState,
  l: Letter,
): { issue: string } | { status: LetterStatus; selectedAt?: string } {
  if (l.decision !== "normal")
    return {
      issue:
        "직원의 일반 분류 확정이 확인되지 않습니다. 분류·회의 기록을 확인해 주세요.",
    };
  if (
    typeof l.postmanId !== "string" ||
    !l.postmanId.trim() ||
    l.postmanId !== l.postmanId.trim()
  )
    return { issue: "선택한 우체부 식별자가 없거나 불명확합니다." };
  if (!Array.isArray(l.history) || !Array.isArray(l.excludedPostmen))
    return {
      issue: "선택 이력 또는 선택 제외 기록의 형식을 확인할 수 없습니다.",
    };
  if (l.excludedPostmen.includes(l.postmanId))
    return { issue: "선택 우체부가 기존 반려/선택 제외 기록과 충돌합니다." };
  if (state.meetings.some((m) => !m.finishedAt && m.letterIds.includes(l.id)))
    return { issue: "진행 중인 고위험군 회의 안건과 충돌합니다." };
  const selection = [...l.history]
    .reverse()
    .find((h) => selectionActions.includes(h.action));
  if (selection && selection.actor !== l.postmanId)
    return { issue: "최근 선택 이력과 현재 우체부 식별자가 다릅니다." };
  const active = state.replies.filter(
    (r) => r.letterId === l.id && r.status !== "rejected",
  );
  if (
    active.some((r) => !["review", "revision", "shipping"].includes(r.status))
  )
    return { issue: "연결된 답장의 처리 상태가 불명확합니다." };
  if (active.length > 1 || active.some((r) => r.postmanId !== l.postmanId))
    return { issue: "연결된 답장 또는 작성 우체부가 선택 정보와 충돌합니다." };
  if (
    !active.length &&
    state.replies.some(
      (r) =>
        r.letterId === l.id &&
        r.postmanId === l.postmanId &&
        r.status === "rejected",
    )
  )
    return {
      issue:
        "같은 우체부의 반려 기록이 남아 있어 선택 상태를 확정할 수 없습니다.",
    };
  const selectedAt = knownSelectionTime(l);
  return {
    status:
      active[0]?.status === "review"
        ? "review"
        : active[0]?.status === "revision"
          ? "revision"
          : active[0]?.status === "shipping"
            ? "shipping"
            : "claimed",
    selectedAt,
  };
}
export function pendingSelectionIssues(state: DemoState) {
  return state.letters
    .filter((l) => l.status === "assignment_pending")
    .flatMap((l) => {
      const result = inspectPendingSelection(state, l);
      return [
        {
          id: l.id,
          reason: "issue" in result ? result.issue : "이전 선택 상태 복원 대기",
        },
      ];
    });
}
export function restorePendingSelections(state: DemoState) {
  for (const l of state.letters) {
    if (l.status !== "assignment_pending") continue;
    const result = inspectPendingSelection(state, l);
    if ("issue" in result) continue;
    l.status = result.status;
    if (result.selectedAt) {
      l.selectedAt ??= result.selectedAt;
      l.assignedAt ??= result.selectedAt;
    }
    l.history.push({
      at: state.now,
      actor: "시연 데이터 마이그레이션",
      action: "일반 편지 자율 선택 복원",
      note:
        "기존 우체부·사본·답장 이력을 보존하고 승인 대기를 제거했습니다." +
        (result.selectedAt
          ? ""
          : " 선택 시각은 기록이 없어 추정하지 않았습니다."),
    });
  }
  return state;
}
