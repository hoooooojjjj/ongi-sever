import { navigate } from "../../app/router";
import { shortCode } from "../../shared/code";
import { usePrototype } from "../prototype/PrototypeContext";
import { statusLabels } from "../prototype/model";
import { postmanLabel } from "../prototype/postman-identity";
import {
  knownSelectionTime,
  pendingSelectionIssues,
} from "../prototype/selection";
import { inMailbox } from "./mailboxes";
import {
  Badge,
  Button,
  Card,
  Empty,
  dateLabel,
} from "../../shared/ui/Primitives";
export function AssignmentsPage() {
  const { state } = usePrototype();
  const issues = pendingSelectionIssues(state);
  const letters = state.letters.filter(
    (l) => inMailbox(l, "reply") && l.status !== "assignment_pending",
  );
  return (
    <>
      <h1>우체부 선택 현황</h1>
      <p className="muted">
        일반 확정 편지는 우체부가 선택하는 즉시 작성할 수 있습니다. 이 화면은
        공개·선택·답장 진행의 조회 전용 화면입니다.
      </p>
      {issues.length > 0 && (
        <Card>
          <h2>확인이 필요한 이전 선택 기록 {issues.length}건</h2>
          <p>
            분류·우체부·답장 정보가 불명확하거나 충돌해 자동 변경하지
            않았습니다. 고위험군 결정은 회의 영역에서 확인해 주세요.
          </p>
          {issues.map((issue) => (
            <p key={issue.id}>
              <strong>{issue.id}</strong> · {issue.reason}{" "}
              <Button
                onClick={() => {
                  const l = state.letters.find((l) => l.id === issue.id)!;
                  navigate("staff/folders/" + l.folderId + "/letters/" + l.id);
                }}
              >
                원본·분류 이력 확인
              </Button>
            </p>
          ))}
        </Card>
      )}
      <div className="table-wrap">
        <table className="workflow-table">
          <thead>
            <tr>
              <th>일반 편지</th>
              <th>공개·선택</th>
              <th>선택한 우체부</th>
              <th>선택 시각</th>
              <th>답장 진행</th>
              <th>제출·검수</th>
              <th>상세</th>
            </tr>
          </thead>
          <tbody>
            {letters.map((l) => {
              const replies = state.replies.filter((r) => r.letterId === l.id);
              const selectedAt = l.postmanId
                ? knownSelectionTime(l)
                : undefined;
              return (
                <tr key={l.id}>
                  <td>
                    <strong>{shortCode(l.id)}</strong>
                  </td>
                  <td>
                    <Badge>
                      {l.status === "available"
                        ? "공개 · 선택 가능"
                        : "선택됨 · 다른 우체부 선택 불가"}
                    </Badge>
                  </td>
                  <td>{postmanLabel(l.postmanId) || "선택 전"}</td>
                  <td>
                    {!l.postmanId
                      ? "선택 전"
                      : selectedAt
                        ? dateLabel(selectedAt)
                        : "선택 시각 기록 없음"}
                  </td>
                  <td>
                    {l.status === "claimed"
                      ? "답장 작성 중"
                      : statusLabels[l.status]}
                  </td>
                  <td>
                    {replies.length
                      ? replies.map((r) => (
                          <p key={r.id}>
                            <a href={"#/staff/replies/" + r.id}>
                              {shortCode(r.id)}
                            </a>
                            {" · v" +
                              r.version +
                              " · " +
                              statusLabels[r.status]}
                          </p>
                        ))
                      : "제출 전"}
                  </td>
                  <td>
                    <Button
                      onClick={() =>
                        navigate(
                          "staff/folders/" + l.folderId + "/letters/" + l.id,
                        )
                      }
                    >
                      편지 열기
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!letters.length && <Empty>일반 확정 편지가 없습니다.</Empty>}
      </div>
    </>
  );
}
