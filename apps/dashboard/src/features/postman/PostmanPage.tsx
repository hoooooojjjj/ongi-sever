import { apiMode } from "../prototype/api-mode";
import { shortCode } from "../../shared/code";
import { mvpGuidelineItems } from "../prototype/mvp-guidelines";
import { useState } from "react";
import { usePrototype, useTask } from "../prototype/PrototypeContext";
import { guidelineItems } from "../prototype/fixtures";
import {
  availableLetters,
  canReadAssignedLetter,
  statusLabels,
  waitingDays,
} from "../prototype/model";
import type { Page } from "../prototype/model";
import { useStoredState } from "../../shared/useStoredState";
import {
  Badge,
  Button,
  Card,
  Empty,
  Field,
  Modal,
  Select,
  Tabs,
  TaskFeedback,
} from "../../shared/ui/Primitives";
import { DocumentViewer } from "../../shared/ui/DocumentViewer";
import { PrototypePageEditor } from "../prototype/PrototypePageEditor";
import { CameraCaptureFlow } from "../../shared/camera/CameraCaptureFlow";
export function PostmanPage({ account }: { account: string }) {
  const { state, data } = usePrototype();
  const task = useTask();
  const [tab, setTab] = useState("choose");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("old");
  const [selected, setSelected] = useState("");
  const [upload, setUpload] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [guide, setGuide] = useState(false);
  const [checked, setChecked] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [release, setRelease] = useState("");
  const [complete, setComplete] = useState("");
  const [failure, setFailure] = useState(false);
  const [drafts, save, error] = useStoredState<Record<string, Page[]>>(
    "ongi.prototype.reply-drafts",
    {},
    !apiMode(),
  );
  const pages = drafts[`${account}/${upload}`] ?? [];
  const savePages = (pages: Page[]) =>
    save({ ...drafts, [`${account}/${upload}`]: pages });
  const availableForAccount = availableLetters(state, account);
  const categoryOptions = [
    ...new Set(availableForAccount.flatMap((l) => l.keywords ?? [l.category])),
  ].sort();
  const available = availableForAccount
    .filter((l) => !category || (l.keywords ?? [l.category]).includes(category))
    .sort((a, b) =>
      sort === "old"
        ? a.receivedAt.localeCompare(b.receivedAt)
        : b.receivedAt.localeCompare(a.receivedAt),
    );
  const mine = state.letters
    .filter((l) => l.postmanId === account)
    .sort(
      (a, b) =>
        Number(b.status === "revision") - Number(a.status === "revision"),
    );
  const letter = state.letters.find((l) => l.id === selected);
  async function submit() {
    if (
      await task.run(
        async () => {
          await data.submitReply({
            id: upload,
            postmanId: account,
            pages,
            guidelines: checked,
          });
        },
        "답장을 제출했습니다.",
        failure,
      )
    ) {
      savePages([]);
      setComplete(upload);
      setUpload("");
      setConfirm(false);
      setTab("mine");
    } else setFailure(false);
  }
  return (
    <div className="mobile-frame">
      <header>
        <Badge>P-01~P-08 · {account}</Badge>
        <h1>
          손편지로 마음을
          <br />
          나누어 주세요
        </h1>
        <p className="muted">
          {apiMode()
            ? account === "시연 우체부 라"
              ? "일반 편지와 고위험군 편지를 확인할 수 있어요."
              : "직원이 일반 분류로 확정한 편지만 표시합니다."
            : account === "시연 우체부 라"
              ? "일반·고위험으로 확정된 합성 편지를 표시합니다."
              : "일반 분류가 확정된 합성 편지만 표시합니다."}
        </p>
      </header>
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          {
            id: "choose",
            label: `고민 편지 고르기 ${availableLetters(state, account).length}`,
          },
          { id: "mine", label: `내 답장 ${mine.length}` },
        ]}
      />
      <TaskFeedback {...task} />
      {tab === "choose" ? (
        <>
          <div className="toolbar">
            <Select
              label="카테고리"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">전체</option>
              {categoryOptions.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
            <Select
              label="정렬"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="old">오래 기다린 순</option>
              <option value="new">최근 접수 순</option>
            </Select>
          </div>
          {!available.length && (
            <Empty>현재 선택할 수 있는 편지가 없어요.</Empty>
          )}
          {available.map((l) => (
            <Card key={l.id}>
              <div className="row between">
                <strong>{shortCode(l.id)}</strong>
                {l.decision === "risk" && (
                  <Badge tone="warning">고위험군</Badge>
                )}
                <Badge>{l.category}</Badge>
              </div>
              <p className="muted">
                {l.region} · 기다린 지 {waitingDays(l, state.now)}일
              </p>
              <p className="muted">
                원문과 원본 사진을 확인한 뒤 답장할 편지를 선택해 주세요.
              </p>
              <Button onClick={() => setSelected(l.id)}>편지 확인·선택</Button>
            </Card>
          ))}
        </>
      ) : (
        <>
          <Button onClick={() => setGuide(true)}>
            답장 쓰기 전에 가이드라인 확인하기
          </Button>
          {!mine.length && (
            <Empty>선택한 편지가 없어요. 고민 편지를 골라 주세요.</Empty>
          )}
          {mine.map((l) => {
            const reply = state.replies
              .filter((r) => r.letterId === l.id && r.postmanId === account)
              .at(-1);
            return (
              <Card
                key={l.id}
                className={l.status === "revision" ? "highlight" : ""}
              >
                <div className="row between">
                  <strong>{shortCode(l.id)}</strong>
                  <Badge tone={l.status === "revision" ? "warning" : "neutral"}>
                    {["review", "shipping"].includes(l.status)
                      ? "답장 완료"
                      : statusLabels[l.status]}
                  </Badge>
                </div>
                <p>{l.category}</p>
                {l.status === "revision" && (
                  <>
                    <ul aria-label="수정 요청 항목">
                      {reply?.feedbackIssues.map((issue) => (
                        <li key={issue}>{issue}</li>
                      ))}
                    </ul>
                    {reply?.message.trim() && (
                      <blockquote>추가 안내: {reply.message}</blockquote>
                    )}
                  </>
                )}
                <Button
                  disabled={!canReadAssignedLetter(l, account)}
                  onClick={() => setSelected(l.id)}
                >
                  원 사연 보기
                </Button>
                {l.status === "assignment_pending" && (
                  <p className="notice">
                    이전 선택 정보에 불명확한 기록이 있습니다. 직원의 우체부
                    선택 현황에서 기록을 확인해 주세요.
                  </p>
                )}
                {canReadAssignedLetter(l, account) &&
                  ["claimed", "revision"].includes(l.status) && (
                    <>
                      <Button
                        variant="primary"
                        onClick={() => {
                          setUpload(l.id);
                          setChecked(false);
                        }}
                      >
                        {l.status === "revision"
                          ? "다시 등록해서 보내기"
                          : "내 답장 등록해서 보내기"}
                      </Button>
                      <Button onClick={() => setRelease(l.id)}>
                        이 편지 답장 포기
                      </Button>
                    </>
                  )}
                {["review", "shipping"].includes(l.status) && (
                  <p className="muted">
                    {l.status === "review"
                      ? "온기 직원이 검수 중이에요."
                      : "검수가 완료되어 발송 대기 중이에요. 실제 발송은 하지 않습니다."}
                  </p>
                )}
              </Card>
            );
          })}
        </>
      )}
      {error && (
        <p role="alert" className="notice error">
          {error}
        </p>
      )}
      {letter && (
        <Modal title={letter.id} onClose={() => setSelected("")}>
          <p>
            {letter.region} · {letter.category}
          </p>
          {availableForAccount.some((item) => item.id === letter.id) ||
          canReadAssignedLetter(letter, account) ? (
            <DocumentViewer pages={letter.pages} text={letter.text} />
          ) : (
            <p className="notice">현재 계정에서 확인할 수 없는 편지입니다.</p>
          )}
          {availableForAccount.some((item) => item.id === letter.id) && (
            <Button
              variant="primary"
              disabled={task.busy}
              onClick={async () => {
                if (
                  await task.run(
                    () =>
                      data.requestLetter({
                        id: letter.id,
                        postmanId: account,
                      }),
                    "내 답장에 담았어요. 바로 원 사연을 읽고 답장을 등록할 수 있습니다.",
                  )
                ) {
                  setSelected("");
                  setTab("mine");
                }
              }}
            >
              이 편지에 답장할게요
            </Button>
          )}
          <TaskFeedback {...task} />
        </Modal>
      )}
      {guide && (
        <Modal
          title="P-05 · 작성 가이드라인 (임시안)"
          onClose={() => setGuide(false)}
        >
          <p className="notice">
            PNG에 제공된 시연용 임시안입니다. 확정된 운영 가이드가 아닙니다.
          </p>
          {(apiMode() ? mvpGuidelineItems : guidelineItems).map((g) => (
            <Card key={g.title}>
              <h3>{g.title}</h3>
              <p>{g.text}</p>
            </Card>
          ))}
          <Button variant="primary" onClick={() => setGuide(false)}>
            확인했어요
          </Button>
        </Modal>
      )}
      {upload && (
        <Modal
          title="답장 사진 등록"
          onClose={() => {
            if (!task.busy) {
              setUpload("");
              setConfirm(false);
            }
          }}
        >
          <p className="upload-hint">고민 편지 {upload}</p>
          <button className="upload-guide-link" onClick={() => setGuide(true)}>
            작성 가이드라인 보기
          </button>
          <Button
            variant="primary"
            disabled={task.busy}
            onClick={() => setCameraOpen(true)}
          >
            답장 촬영하기
          </Button>
          <PrototypePageEditor pages={pages} onChange={savePages} reply />
          <Field label="제출 전 확인">
            <span className="check">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
              />
              작성 가이드라인을 확인했어요
            </span>
          </Field>
          {!apiMode() && (
            <details className="upload-demo-tools">
              <summary>시연 도구</summary>
              <label className="check">
                <input
                  type="checkbox"
                  checked={failure}
                  onChange={(e) => setFailure(e.target.checked)}
                />
                다음 제출 1회 실패 시연
              </label>
            </details>
          )}
          <TaskFeedback {...task} />
          {confirm ? (
            <div className="notice">
              <p>답장 1통 · {pages.length}장을 보낼까요?</p>
              <div className="row">
                <Button disabled={task.busy} onClick={() => setConfirm(false)}>
                  돌아가기
                </Button>
                <Button
                  variant="primary"
                  disabled={task.busy || !checked || !pages.length}
                  onClick={() => {
                    void submit();
                  }}
                >
                  {task.error ? "다시 시도" : "답장 제출 확인"}
                </Button>
              </div>
            </div>
          ) : (
            <Button
              variant="primary"
              disabled={!pages.length || !checked || task.busy}
              onClick={() => setConfirm(true)}
            >
              답장 보내기
            </Button>
          )}
        </Modal>
      )}
      <CameraCaptureFlow
        open={cameraOpen}
        title="답장 촬영"
        itemLabel="답장"
        itemIndex={1}
        totalSavedCount={pages.length}
        continuousBatch={false}
        guideTooltip="답장 전체가 잘리지 않게 맞춰 주세요"
        maxCaptureDimension={apiMode() ? 1600 : 1200}
        onSave={(photos) => {
          savePages([...pages, ...photos]);
          setCameraOpen(false);
        }}
        onClose={() => setCameraOpen(false)}
        onFallbackToFile={() => setCameraOpen(false)}
      />
      {release && (
        <Modal title="답장 작성을 그만둘까요?" onClose={() => setRelease("")}>
          <p>편지는 다른 우체부가 선택할 수 있도록 목록으로 돌아갑니다.</p>
          <TaskFeedback {...task} />
          <Button
            variant="danger"
            disabled={task.busy}
            onClick={async () => {
              if (
                await task.run(() =>
                  data.releaseLetter({ id: release, postmanId: account }),
                )
              ) {
                setRelease("");
              }
            }}
          >
            답장 포기 확인
          </Button>
        </Modal>
      )}
      {complete && (
        <Modal
          title="P-08 · 수고하셨어요, 우체부님!"
          onClose={() => setComplete("")}
        >
          <div className="celebration">✉</div>
          <p>{complete} 편지의 답장을 온기에 보냈어요.</p>
          <p>
            {state.replies
              .filter((r) => r.letterId === complete && r.postmanId === account)
              .map((r) => (
                <Badge key={r.id}>{r.id + " · v" + r.version}</Badge>
              ))}
          </p>
          <p>
            등록된 답장은 온기 직원이 확인합니다. 실제 발송은 하지 않습니다.
          </p>
          <Badge>답장 완료</Badge>
          <Button
            variant="primary"
            onClick={() => {
              setComplete("");
              setTab("choose");
            }}
          >
            처음 화면으로
          </Button>
        </Modal>
      )}
    </div>
  );
}
