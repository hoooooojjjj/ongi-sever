import { createId } from "../../shared/id";
import { initialState, sampleLetter, sampleReply } from "./fixtures";
import { batchKey, categories, pending, isPendingMeetingReply } from "./model";
import type { Command, DemoState, Letter, Page } from "./model";
import {
  applyProcessingTick,
  queueLetter,
  queueReply,
  retriedJob,
} from "./processing";
import { needsDirectReview } from "./processing-model";
import { revisionRequestError } from "./revision-feedback";
import { discardExpired, purgeExpiredDiscards } from "./trash";
import {
  canQuickLetter,
  canQuickReply,
  reviewConfirmed,
} from "./review-routing";
function requireValue(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
function pagesValid(pages: Page[]) {
  requireValue(
    pages.length > 0 && pages.length <= 12,
    "이미지를 1~12장 등록해 주세요.",
  );
  requireValue(
    pages.every((p) => /^data:image\/(png|jpeg|webp|svg\+xml)[;,]/.test(p.src)),
    "지원하지 않는 이미지입니다.",
  );
}
export function applyCommand(
  current: DemoState,
  command: Command,
  at = Date.now(),
): DemoState {
  if (command.type === "processingTick")
    return applyProcessingTick(current, command);
  if (command.type === "reset") return initialState();
  const s = structuredClone(current);
  const letter = (id: string) => {
    const l = s.letters.find((x) => x.id === id);
    requireValue(l, "편지를 찾을 수 없습니다.");
    return l;
  };
  const record = (l: Letter, action: string, note = "", actor = "시연 직원") =>
    l.history.push({ at: s.now, action, note, actor });
  const currentMeeting = () => {
    const m = s.meetings.find((m) => !m.finishedAt);
    requireValue(m, "진행 중인 회의가 없습니다.");
    return m;
  };
  switch (command.type) {
    case "uploadBatch": {
      const b = command.input;
      requireValue(
        b.region.trim() &&
          b.volunteer.trim() &&
          Number.isFinite(Date.parse(b.collectedAt)),
        "수거 지역·일시와 시연 봉사자 이름을 입력해 주세요.",
      );
      requireValue(
        b.letters.length > 0 && b.letters.length <= 50,
        "편지 1~50통을 등록해 주세요.",
      );
      b.letters.forEach((l) => pagesValid(l.pages));
      const requestKey = batchKey(b);
      if (s.imports.includes(requestKey)) return current;
      requireValue(
        new Set(b.letters.map((l) => l.id)).size === b.letters.length,
        "같은 편지 초안이 묶음 안에 중복되어 있습니다.",
      );
      requireValue(
        b.letters.every(
          (l) =>
            l.id.trim() &&
            !s.imports.includes(`letter:${l.id}`) &&
            !s.letters.some((existing) => existing.id === l.id),
        ),
        "이미 접수된 편지가 포함되어 있습니다. 접수 목록을 확인해 주세요.",
      );
      s.imports.push(requestKey);
      s.imports.push(...b.letters.map((l) => `letter:${l.id}`));
      const id = `F-${createId().slice(0, 8).toUpperCase()}`;
      s.folders.unshift({
        id,
        region: b.region,
        collectedAt: b.collectedAt,
        receivedAt: s.now,
        volunteer: b.volunteer,
        submissionKey: requestKey,
      });
      s.letters.push(
        ...b.letters.map((l, i) =>
          queueLetter(
            { ...sampleLetter(i, id, s.now, b.region, l.pages), id: l.id },
            i,
            at,
          ),
        ),
      );
      break;
    }
    case "acknowledgeIntake": {
      for (const f of command.receipt.folders)
        if (
          s.folders.some(
            (current) =>
              current.id === f.id && current.receivedAt === f.receivedAt,
          ) &&
          !s.inbox.folderIds.includes(f.id)
        )
          s.inbox.folderIds.push(f.id);
      for (const r of command.receipt.replies) {
        const current = s.replies.find((x) => x.id === r.id);
        if (
          current &&
          Number.isInteger(r.version) &&
          r.version > 0 &&
          r.version <= current.version
        )
          s.inbox.replyVersions[r.id] = Math.max(
            s.inbox.replyVersions[r.id] ?? 0,
            r.version,
          );
      }
      break;
    }
    case "importLetters": {
      requireValue(
        !s.imports.includes("letters"),
        "이 샘플 묶음은 이미 불러왔습니다. 초기화 후 다시 시연할 수 있어요.",
      );
      const id = "F-NEW-SAMPLE";
      s.folders.unshift({
        id,
        region: "대구",
        collectedAt: s.now,
        receivedAt: s.now,
        volunteer: "샘플 불러오기",
      });
      s.letters.push(
        ...Array.from({ length: 5 }, (_, i) =>
          queueLetter(sampleLetter(i, id, s.now, "대구"), i, at),
        ),
      );
      s.imports.push("letters");
      break;
    }
    case "importReplies": {
      requireValue(
        !s.imports.includes("replies"),
        "샘플 답장은 이미 불러왔습니다.",
      );
      // A dedicated synthetic folder keeps sample replies from claiming a user's in-progress letter.
      const id = "F-REPLY-SAMPLE";
      s.folders.push({
        id,
        region: "부산",
        collectedAt: s.now,
        receivedAt: s.now,
        volunteer: "답장 시연",
      });
      (["unreadable", "rewrite", "pass", "analyzing"] as const).forEach(
        (kind, i) => {
          const l = sampleLetter(0, id, s.now, "부산");
          l.status = "review";
          l.decision = "normal";
          l.postmanId = "시연 우체부 나";
          l.assignedAt = s.now;
          s.letters.push(l);
          s.replies.push(
            queueReply(
              sampleReply(l.id, l.postmanId!, s.now, kind),
              i,
              at,
              i === 0 ? "unreadable" : i === 3 ? "ai_failed" : "success",
            ),
          );
        },
      );
      s.imports.push("replies");
      break;
    }
    case "requestDetailedReview": {
      const entity =
        command.target === "letter"
          ? letter(command.id)
          : s.replies.find((r) => r.id === command.id);
      requireValue(
        entity &&
          (command.target === "letter"
            ? entity.status === "pending"
            : entity.status === "review"),
        "직원 검토 대기 항목만 정밀 검토로 지정할 수 있습니다.",
      );
      if (entity.reviewPreference) return current;
      const reason =
        command.reason?.trim() ||
        "직원이 사본과 분석 결과의 정밀 확인을 요청했습니다.";
      entity.reviewPreference = {
        mode: "detailed",
        at: s.now,
        actor: "시연 직원",
        reason,
        inputVersion: entity.processing.inputVersion,
      };
      entity.history.push({
        at: s.now,
        actor: "시연 직원",
        action: "정밀 검토 지정",
        note: reason,
      });
      break;
    }
    case "classify": {
      requireValue(command.ids.length, "선택한 편지가 없습니다.");
      if (
        command.quickReview ||
        (!command.manualReview &&
          new Set(command.ids).size > 1 &&
          command.decision === "normal")
      ) {
        requireValue(
          command.decision === "normal",
          "빠른 확인에서는 일반 확정만 할 수 있습니다.",
        );
        for (const id of new Set(command.ids)) {
          const l = letter(id);
          requireValue(
            canQuickLetter(l),
            "일반 확정 일괄 처리에는 빠른 확인 조건을 충족한 편지만 선택해 주세요.",
          );
          requireValue(
            reviewConfirmed(l, command.quickReview?.[id]),
            "사본·근거를 직접 확인한 최신 편지만 확정해 주세요. 결과가 바뀌면 다시 확인해야 합니다.",
          );
        }
      }
      for (const id of new Set(command.ids)) {
        const l = letter(id);
        requireValue(pending(l), "검토 대기 편지만 분류할 수 있습니다.");
        const category = command.category ?? l.category;
        requireValue(
          categories.includes(category),
          "카테고리를 선택해 주세요.",
        );
        if (
          (l.processing.aiStatus !== "completed" ||
            needsDirectReview(l.processing)) &&
          command.decision !== "hold"
        ) {
          requireValue(
            command.manualReview,
            "분석 전·실패·판독 불가 편지는 사본 직접 확인을 표시해 주세요.",
          );
          requireValue(
            command.riskSignal?.trim(),
            "판독 불가 편지는 고위험 신호를 직접 입력해 주세요.",
          );
          requireValue(
            !(
              command.riskSignal === "모르겠음" && command.decision === "normal"
            ),
            "고위험 여부가 불명확하면 고위험군으로 분류해 주세요.",
          );
        }
        l.category = category;
        if (command.keywords) {
          const before = l.keywords ?? [];
          if (JSON.stringify(before) !== JSON.stringify(command.keywords))
            l.history.push({
              at: s.now,
              actor: "시연 직원",
              action: "카테고리 수정",
              note: JSON.stringify({ before, after: command.keywords }),
            });
          l.keywords = command.keywords;
        }
        l.memo = command.memo ?? l.memo;
        l.riskSignal = command.riskSignal ?? l.riskSignal;
        delete l.reviewResumedAt;
        if (command.decision === "hold") {
          const reason = command.holdReason?.trim();
          requireValue(reason, "보류 사유를 입력해 주세요.");
          l.status = "held";
          l.holdReason = reason;
          l.heldAt = s.now;
          delete l.decision;
          delete l.discardedAt;
        } else {
          l.decision = command.decision;
          l.status =
            command.decision === "normal"
              ? "available"
              : command.decision === "risk"
                ? "meeting"
                : "discarded";
          if (command.decision === "discard")
            l.discardedAt = new Date(
              Math.max(Date.parse(s.now), at),
            ).toISOString();
          else delete l.discardedAt;
        }
        record(
          l,
          `직원 분류: ${command.decision}`,
          command.decision === "hold"
            ? `${l.holdReason}\n${l.memo}`.trim()
            : [
                l.memo,
                command.quickReview
                  ? "빠른 확인 · 사본과 근거 직접 확인 후 직원 확정"
                  : "",
              ]
                .filter(Boolean)
                .join("\n"),
        );
      }
      break;
    }
    case "updateHeld": {
      const l = letter(command.id);
      requireValue(l.status === "held", "보류 중인 편지만 수정할 수 있습니다.");
      requireValue(command.reason.trim(), "보류 사유를 입력해 주세요.");
      l.holdReason = command.reason.trim();
      l.memo = command.memo;
      record(l, "보류 사유·메모 수정", `${l.holdReason}\n${l.memo}`.trim());
      break;
    }
    case "resumeReview": {
      const l = letter(command.id);
      requireValue(
        l.status === "held",
        "보류 중인 편지만 검토를 재개할 수 있습니다.",
      );
      l.status = "pending";
      delete l.decision;
      l.reviewResumedAt = s.now;
      record(
        l,
        "보류 해제 · 분류 검토 재개",
        l.holdReason ?? "이전 보류 사유 기록 없음",
      );
      break;
    }
    case "restoreDiscarded": {
      const l = letter(command.id);
      requireValue(
        l.status === "discarded" && l.decision === "discard",
        "휴지통의 편지만 복원할 수 있습니다.",
      );
      requireValue(
        l.discardedAt && !discardExpired(l, Math.max(Date.parse(s.now), at)),
        "복원 기간이 지났거나 폐기 시각을 확인할 수 없습니다.",
      );
      l.status = "pending";
      delete l.decision;
      delete l.discardedAt;
      record(l, "휴지통에서 복원");
      break;
    }
    case "claim": {
      const l = letter(command.id);
      requireValue(command.postmanId.trim(), "시연 계정을 선택해 주세요.");
      const unwrittenCount = s.letters.filter(
        (x) =>
          x.postmanId === command.postmanId &&
          ["claimed", "assignment_pending", "revision"].includes(x.status),
      ).length;
      requireValue(
        unwrittenCount < 4,
        "내 답장함에 편지가 가득 찼어요. 이미 네 통의 편지가 담겨 있어요.",
      );
      requireValue(
        (l.status === "available" ||
          (l.status === "meeting" && l.decision === "risk") ||
          isPendingMeetingReply(s, l)) &&
          !l.excludedPostmen.includes(command.postmanId),
        "이미 선택되었거나 선택할 수 없는 편지입니다.",
      );
      requireValue(
        l.decision === "normal" ||
          (l.decision === "risk" && command.postmanId === "시연 우체부 라"),
        "이 편지는 해당 우체부가 선택할 수 없습니다.",
      );
      l.status = "claimed";
      l.postmanId = command.postmanId;
      l.selectedAt = s.now;
      l.assignedAt = s.now;
      l.lastOpenedAt = s.now;
      record(
        l,
        "우체부 선택",
        "확정 편지를 자율 선택했습니다. 즉시 답장을 작성할 수 있습니다.",
        command.postmanId,
      );
      break;
    }
    case "openLetter": {
      const l = letter(command.id);
      if (
        l.postmanId === command.postmanId &&
        ["claimed", "revision"].includes(l.status)
      ) {
        l.lastOpenedAt = s.now;
      }
      break;
    }
    case "assign": {
      throw new Error(
        "일반 편지의 직원 배정 승인 절차는 종료되었습니다. 선택 현황은 조회만 하며 고위험군 담당자는 회의에서 결정합니다.",
      );
    }
    case "release": {
      const l = letter(command.id);
      requireValue(
        l.postmanId === command.postmanId &&
          ["claimed", "revision"].includes(l.status),
        "작성 중 또는 수정 요청 상태에서만 포기할 수 있습니다.",
      );
      for (const r of s.replies.filter(
        (r) => r.letterId === l.id && r.status === "revision",
      )) {
        r.status = "rejected";
        r.history.push({
          at: s.now,
          action: "답장 포기",
          actor: command.postmanId,
          note: "",
        });
      }
      l.status = "available";
      delete l.postmanId;
      delete l.assignedAt;
      delete l.selectedAt;
      delete l.lastOpenedAt;
      record(l, "답장 포기", "", command.postmanId);
      break;
    }
    case "submitReply": {
      const l = letter(command.id);
      pagesValid(command.pages);
      requireValue(command.guidelines, "작성 가이드라인 확인이 필요합니다.");
      requireValue(
        l.postmanId === command.postmanId &&
          (l.decision === "normal" ||
            (l.decision === "risk" &&
              command.postmanId === "시연 우체부 라")) &&
          ["claimed", "revision"].includes(l.status),
        "이 계정에서 제출할 수 없는 편지입니다.",
      );
      const r = s.replies.find(
        (r) =>
          r.letterId === l.id &&
          r.postmanId === command.postmanId &&
          r.status === "revision",
      );
      if (r) {
        const {
          previousVersions: _previous,
          history: _history,
          approvedVersion: _approval,
          ...snapshot
        } = r;
        r.previousVersions.push(structuredClone(snapshot));
        delete r.approvedVersion;
        r.history.push({
          at: s.now,
          action: `수정본 제출 (v${r.version + 1})`,
          actor: command.postmanId,
          note: r.message,
        });
        r.pages = command.pages;
        r.version++;
        r.status = "review";
        r.submittedAt = s.now;
        r.recommendation = "pass";
        r.confidence = null;
        r.issues = [];
        r.evidence = [];
        r.evaluation = [];
        r.memo = "";
        r.message = "";
        queueReply(r, 0, at);
      } else
        s.replies.push(
          queueReply(
            sampleReply(l.id, command.postmanId, s.now, "pass", command.pages),
            0,
            at,
          ),
        );
      l.status = "review";
      record(l, "답장 제출", "", command.postmanId);
      break;
    }
    case "review": {
      requireValue(command.ids.length, "답장을 선택해 주세요.");
      if (command.decision === "revision") {
        const error = revisionRequestError(command.issues, command.message);
        requireValue(!error, error);
      }
      if (command.quickReview || new Set(command.ids).size > 1) {
        requireValue(
          command.decision === "pass",
          "빠른 확인과 일괄 검수에서는 통과만 할 수 있습니다.",
        );
        for (const id of new Set(command.ids)) {
          const r = s.replies.find((r) => r.id === id);
          requireValue(
            r && canQuickReply(r),
            "일괄 통과에는 빠른 확인 조건을 충족한 답장만 선택해 주세요.",
          );
          requireValue(
            reviewConfirmed(r, command.quickReview?.[id]),
            "답장 사본·근거를 직접 확인한 최신 버전만 통과해 주세요. 결과가 바뀌면 다시 확인해야 합니다.",
          );
        }
      }
      for (const id of new Set(command.ids)) {
        const r = s.replies.find((r) => r.id === id);
        requireValue(
          r && r.status === "review",
          "검수 중인 답장만 처리할 수 있습니다.",
        );
        requireValue(
          r.processing.aiStatus === "completed" ||
            (command.manualReview && command.evaluation.length === 4),
          "모의 분석 완료 후 검수하거나 사본을 직접 확인하고 네 항목을 평가해 주세요.",
        );
        requireValue(
          command.ids.length === 1 ||
            (r.processing.aiStatus === "completed" &&
              r.recommendation === "pass" &&
              command.decision === "pass"),
          "통과 추천 답장만 일괄 통과할 수 있습니다.",
        );
        if (
          r.recommendation === "unreadable" ||
          r.processing.aiStatus !== "completed"
        )
          requireValue(
            command.evaluation.length === 4,
            "가이드라인 네 항목을 직접 평가해 주세요.",
          );
        requireValue(
          command.versions[r.id] === r.version,
          "답장 버전이 변경됐습니다. 최신 수정본을 다시 확인해 주세요.",
        );
        const l = letter(r.letterId);
        requireValue(
          l.postmanId === r.postmanId && l.status === "review",
          "편지와 답장 상태가 일치하지 않습니다.",
        );
        r.memo = command.memo;
        r.message = command.message.trim();
        r.feedbackIssues = [...command.issues];
        r.evaluation = command.evaluation;
        if (command.decision === "pass") r.approvedVersion = r.version;
        else delete r.approvedVersion;
        r.status =
          command.decision === "pass"
            ? "shipping"
            : command.decision === "revision"
              ? "revision"
              : "rejected";
        r.history.push({
          at: s.now,
          action: command.decision,
          actor: "시연 직원",
          note: [
            command.memo,
            r.message,
            ...r.feedbackIssues,
            command.quickReview
              ? "빠른 확인 · 사본과 근거 직접 확인 후 직원 확정"
              : "",
          ]
            .filter(Boolean)
            .join(" · "),
        });
        l.status =
          command.decision === "pass"
            ? "shipping"
            : command.decision === "revision"
              ? "revision"
              : "available";
        if (command.decision === "reject") {
          l.excludedPostmen.push(r.postmanId);
          delete l.postmanId;
          delete l.assignedAt;
          delete l.selectedAt;
        }
        record(
          l,
          `직원 답장 검수 v${r.version}: ${command.decision}`,
          command.memo,
        );
      }
      break;
    }
    case "retryProcessing": {
      const entity =
        command.target === "letter"
          ? s.letters.find((x) => x.id === command.id)
          : s.replies.find((x) => x.id === command.id);
      requireValue(entity, "처리 대상을 찾을 수 없습니다.");
      requireValue(
        needsDirectReview(entity.processing),
        "실패 또는 판독 불가 작업만 재시도할 수 있습니다.",
      );
      if (command.target === "reply")
        requireValue(
          (entity as (typeof s.replies)[number]).status === "review",
          "검수가 끝난 답장은 재분석하지 않습니다.",
        );
      const hadOcr = entity.processing.ocrStatus === "completed";
      entity.processing = retriedJob(entity.processing, at);
      if (!hadOcr) entity.text = "";
      if (command.target === "letter")
        (entity as (typeof s.letters)[number]).analysis = {
          kind: "awaiting",
          necessity: "unknown",
          confidence: null,
          evidence: [],
          riskSignals: [],
        };
      else {
        const r = entity as (typeof s.replies)[number];
        r.recommendation = "analyzing";
        r.issues = [];
        r.evidence = [];
        r.rag = "";
      }
      break;
    }
    case "startMeeting": {
      requireValue(
        !s.meetings.some((m) => !m.finishedAt),
        "이미 진행 중인 회의가 있습니다.",
      );
      const ls = s.letters
        .filter((l) => l.status === "meeting")
        .sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
      requireValue(ls.length, "회의 안건이 없습니다.");
      s.meetings.push({
        id: `M-${createId().slice(0, 8)}`,
        startedAt: s.now,
        letterIds: ls.map((l) => l.id),
        decisions: {},
        rounds: Object.fromEntries(ls.map((l) => [l.id, l.round])),
      });
      break;
    }
    case "saveMeeting": {
      const m = currentMeeting();
      const d = command.decision;
      requireValue(
        m.letterIds.includes(command.letterId),
        "이번 회의의 안건이 아닙니다.",
      );
      requireValue(
        d.assignee.trim() && d.memo.trim(),
        "담당자와 회의 메모를 입력해 주세요.",
      );
      if (d.action === "재논의")
        requireValue(
          d.reason.trim() && d.todo.trim(),
          "재논의 사유와 다음 회의 할 일을 입력해 주세요.",
        );
      m.decisions[command.letterId] = d;
      break;
    }
    case "finishMeeting": {
      const m = currentMeeting();
      for (const id of m.letterIds) {
        const l = letter(id);
        const d = m.decisions[id];
        if (!d) {
          record(l, "미논의 · 다음 회의로");
          continue;
        }
        record(
          l,
          `회의 ${l.round}차: ${d.action}`,
          [d.assignee, d.memo, d.reason, d.todo].filter(Boolean).join(" · "),
        );
        if (d.action === "재논의") l.round++;
        else if (d.action === "일반 편지로 전환") {
          l.status = "available";
          l.decision = "normal";
        } else if (["전문 상담가 답장", "외부 기관 연계"].includes(d.action)) {
          l.status = "available";
          l.decision = "risk";
        } else l.status = "resolved";
      }
      m.finishedAt = s.now;
      break;
    }
    case "recordMeeting": {
      requireValue(
        !s.meetings.some((m) => !m.finishedAt),
        "진행 중인 기존 회의를 먼저 마무리해 주세요.",
      );
      const l = letter(command.letterId);
      requireValue(l.status === "meeting", "현재 회의 안건이 아닙니다.");
      const d = command.decision;
      requireValue(d.assignee.trim(), "담당자를 입력해 주세요.");
      s.meetings.push({
        id: `M-${createId().slice(0, 8)}`,
        startedAt: s.now,
        finishedAt: s.now,
        letterIds: [l.id],
        decisions: { [l.id]: d },
        rounds: { [l.id]: l.round },
      });
      record(
        l,
        `회의 ${l.round}차: ${d.action}`,
        [d.assignee, d.memo, d.reason, d.todo].filter(Boolean).join(" · "),
      );
      if (d.action === "재논의") l.round++;
      else if (d.action === "일반 편지로 전환") {
        l.status = "available";
        l.decision = "normal";
      } else if (["전문 상담가 답장", "외부 기관 연계"].includes(d.action)) {
        l.status = "available";
        l.decision = "risk";
      } else l.status = "resolved";
      break;
    }
    case "advanceTime": {
      requireValue(
        Number.isInteger(command.days) &&
          command.days > 0 &&
          command.days <= 30,
        "1~30일만 진행할 수 있습니다.",
      );
      s.now = new Date(
        Date.parse(s.now) + command.days * 86400000,
      ).toISOString();
      const nowMs = Date.parse(s.now);
      const expiryMs = 21 * 86400000;
      for (const l of s.letters) {
        if (l.status !== "claimed") continue;
        const ref = l.selectedAt ?? l.assignedAt ?? l.lastOpenedAt;
        const refMs = ref ? Date.parse(ref) : NaN;
        if (!Number.isNaN(refMs) && nowMs - refMs >= expiryMs) {
          const prevPostmanId = l.postmanId;
          l.status = "available";
          delete l.postmanId;
          delete l.assignedAt;
          delete l.selectedAt;
          delete l.lastOpenedAt;
          record(
            l,
            "자동 포기",
            `${prevPostmanId ? `[${prevPostmanId}] ` : ""}3주 동안 답장이 작성되지 않아 편지함으로 자동 반환되었습니다.`,
            "시스템",
          );
        }
      }
      break;
    }
  }
  return purgeExpiredDiscards(s, Date.parse(s.now));
}
