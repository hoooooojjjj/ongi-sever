import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID, createHash } from "node:crypto";
import { z } from "zod";
import type { MvpDocument, MvpRun, ProcessingJob } from "@ongi/contracts";
import {
  STANDARD_LETTER_CATEGORIES,
  normalizeSingleLetterCategory,
} from "../../ai/index";
import { UnitOfWork } from "./store";
import { discardExpiryAt } from "./retention";
export const actors = [
  { id: "staff", role: "staff", name: "시연 직원" },
  { id: "volunteer", role: "volunteer", name: "시연 봉사자" },
  ...["가", "나", "다", "라"].map((x) => ({
    id: `시연 우체부 ${x}`,
    role: "postman",
    name: `시연 우체부 ${x}`,
  })),
];
const anonymousPostmanPattern =
  /^anonymous-postman:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function resolveActor(id: string) {
  return (
    actors.find((actor) => actor.id === id) ??
    (anonymousPostmanPattern.test(id)
      ? { id, role: "postman" as const, name: "익명 우체부" }
      : undefined)
  );
}
const uuid = z.uuid(),
  short = z.string().trim().min(1).max(500),
  memo = z.string().max(4000),
  ids = z.array(uuid).min(1).max(100),
  versions = z.record(z.string(), z.number().int().positive());
const page = z.object({ assetId: uuid }).strict();
const content = z
  .object({
    text: z
      .string()
      .refine((v) => Array.from(v).length <= 20000)
      .optional(),
    pages: z.array(page).max(20).optional(),
  })
  .strict()
  .refine(
    (v) =>
      (v.text !== undefined && v.pages === undefined && !!v.text.trim()) ||
      (v.text === undefined && v.pages !== undefined && v.pages.length > 0),
  );
const confirmations = z
  .record(
    z.string(),
    z.object({ stamp: z.string(), confirmed: z.boolean() }).strict(),
  )
  .optional();
const category = z
  .enum([...STANDARD_LETTER_CATEGORIES, "학교", "진로", "관계", "인간관계"] as [
    string,
    ...string[],
  ])
  .transform((value) => normalizeSingleLetterCategory(value) ?? "기타");
const meetingDecision = z
  .object({
    action: z.enum([
      "전문 상담가 답장",
      "외부 기관 연계",
      "일반 편지로 전환",
      "재논의",
    ]),
    assignee: short,
    memo,
    reason: memo,
    todo: memo,
  })
  .strict();
export const commands = {
  intake: z
    .object({
      region: short,
      collectedAt: z.iso.datetime({ offset: true }),
      volunteer: short,
      letters: z.array(z.object({ content }).strict()).min(1).max(20),
    })
    .strict(),
  classify: z
    .object({
      quickReview: confirmations,
      ids,
      decision: z.enum(["normal", "risk", "discard", "hold"]),
      category: category.default("기타"),
      keywords: z.array(z.string().trim().min(1).max(30)).max(5).optional(),
      memo: memo.default(""),
      riskSignal: memo.default(""),
      holdReason: memo.optional(),
      manualReview: z.boolean().optional(),
    })
    .strict(),
  updateHeld: z.object({ id: uuid, reason: short, memo }).strict(),
  resumeReview: z.object({ id: uuid }).strict(),
  restoreDiscarded: z.object({ id: uuid }).strict(),
  requestDetailedReview: z
    .object({
      id: uuid,
      target: z.enum(["letter", "reply"]),
      reason: memo.optional(),
    })
    .strict(),
  claim: z.object({ id: uuid, postmanId: short }).strict(),
  openLetter: z.object({ id: uuid, postmanId: short }).strict(),
  release: z.object({ id: uuid, postmanId: short }).strict(),
  submitReply: z
    .object({
      id: uuid,
      postmanId: short,
      content,
      guidelines: z.literal(true),
    })
    .strict(),
  review: z
    .object({
      quickReview: confirmations,
      ids,
      decision: z.enum(["pass", "revision", "reject"]),
      memo,
      message: memo,
      issues: z.array(short).max(20),
      evaluation: z.array(z.boolean()).max(4),
      versions,
      manualReview: z.boolean().optional(),
    })
    .strict(),
  acknowledgeIntake: z
    .object({
      folders: z
        .array(z.object({ id: uuid, receivedAt: z.string() }).strict())
        .max(1000),
      replies: z
        .array(
          z.object({ id: uuid, version: z.number().int().positive() }).strict(),
        )
        .max(1000),
    })
    .strict(),
  startMeeting: z.object({}).strict(),
  saveMeeting: z
    .object({
      letterId: uuid,
      decision: meetingDecision.extend({ memo: short }),
    })
    .strict(),
  finishMeeting: z.object({}).strict(),
  recordMeeting: z
    .object({ letterId: uuid, decision: meetingDecision })
    .strict(),
  retry: z.object({ target: z.enum(["letter", "reply"]), id: uuid }).strict(),
};
export const commandEnvelope = z
  .object({ actor: short, requestId: uuid, versions, args: z.unknown() })
  .strict();
export function fail(ok: unknown, code = "MVP_INVALID_TRANSITION"): asserts ok {
  if (!ok) throw new BadRequestException(code);
}
export function requireEntity(
  u: UnitOfWork,
  table: "letters" | "replies",
  id: string,
  expected: Record<string, number>,
) {
  const value = u.get(table, id);
  if (!value) throw new NotFoundException("MVP_NOT_FOUND");
  const row = u.rows[table].find((r) => r.id === id)!;
  if (expected[id] !== row.revision)
    throw new ConflictException("MVP_VERSION_CONFLICT");
  return value;
}
function canonical(v: any): any {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === "object")
    return Object.fromEntries(
      Object.keys(v)
        .sort()
        .map((k) => [k, canonical(v[k])]),
    );
  return v;
}
export const hash = (v: unknown) =>
  createHash("sha256")
    .update(JSON.stringify(canonical(v)))
    .digest("hex");
export const job = (version = 1): ProcessingJob => ({
  id: randomUUID(),
  inputVersion: version,
  sampleIndex: 0,
  scenario: "success",
  attempt: 1,
  queuedAt: Date.now(),
  ocrStartedAt: 0,
  ocrFinishedAt: 0,
  aiStartedAt: 0,
  aiFinishedAt: 0,
  ocrStatus: "pending",
  aiStatus: "pending",
  updatedAt: Date.now(),
  error: "",
});
export function queue(
  u: UnitOfWork,
  document: MvpDocument,
  kind: MvpRun["kind"],
) {
  u.put("runs", {
    id: randomUUID(),
    documentId: document.id,
    originalDocumentId: document.originalDocumentId,
    kind,
    status: "queued",
    attempt: 0,
  });
}
function record(
  u: UnitOfWork,
  entity: any,
  actor: string,
  action: string,
  note = "",
) {
  const event = {
    id: randomUUID(),
    entityId: entity.id,
    at: new Date().toISOString(),
    actor,
    action,
    note,
  };
  u.put("events", event);
  entity.history ??= [];
  entity.history.push(event);
}
function doc(
  u: UnitOfWork,
  entity: any,
  input: z.infer<typeof content>,
  reply = false,
  originalDocumentId?: string,
) {
  const d: MvpDocument = {
    id: randomUUID(),
    ...(reply ? { replyId: entity.id } : { letterId: entity.id }),
    version: reply ? entity.version : 1,
    source: input.text ? "temporary_text" : "image",
    status: input.text ? "completed" : "queued",
    originalDocumentId,
    pages: [],
  };
  if (input.text) {
    fail(Array.from(input.text).length <= 20000, "ANALYSIS_INPUT_LIMIT");
    d.pages = [
      {
        id: randomUUID(),
        name: "임시 텍스트 입력",
        text: input.text,
        quality: "unverified",
        warnings: [],
        uncertain: [],
      },
    ];
    d.contentHash = hash(d.pages);
  } else
    for (const p of input.pages!) {
      const asset = u.get("assets", p.assetId);
      fail(
        asset?.status === "ready" && !asset.documentId,
        "MVP_ASSET_NOT_READY",
      );
      asset.documentId = d.id;
      u.put("assets", asset);
      d.pages.push({
        id: asset.id,
        name: asset.name,
        path: asset.path,
        text: "",
        quality: "unverified",
        warnings: [],
        uncertain: [],
      });
    }
  entity.documentId = d.id;
  entity.pages = d.pages.map((p) => ({ id: p.id, name: p.name, src: "" }));
  entity.text = input.text ?? "";
  entity.processing = job(d.version);
  if (d.source === "temporary_text") entity.processing.ocrStatus = "skipped";
  u.put("documents", d);
  if (d.source === "image") queue(u, d, "ocr");
  else if (reply) queue(u, d, "rewrite");
  else {
    queue(u, d, "risk");
    queue(u, d, "replyNecessity");
  }
  return d;
}
function activeClaim(u: UnitOfWork, id: string) {
  return u.list(
    "claims",
    (c) =>
      c.letterId === id &&
      ["active", "submitted", "revision"].includes(c.status),
  )[0];
}
function pendingMeetingReply(u: UnitOfWork, l: any) {
  if (l.status !== "resolved" || l.decision !== "risk" || l.postmanId)
    return false;
  const meetings = u.list("meetings", (m) => m.letterIds.includes(l.id));
  if (meetings.some((m) => !m.finishedAt)) return false;
  const latest = meetings
    .filter((m) => m.finishedAt && m.decisions[l.id])
    .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))[0];
  return ["전문 상담가 답장", "외부 기관 연계"].includes(
    latest?.decisions[l.id].action ?? "",
  );
}
export const CLAIM_AUTO_RELEASE_MS = 21 * 86400000;
export const MAX_ACTIVE_POSTMAN_CLAIMS = 4;
export function expireStaleClaims(u: UnitOfWork, nowMs = Date.now()) {
  const nowIso = new Date(nowMs).toISOString();
  let changed = false;
  for (const l of u.list("letters", (x) => x.status === "claimed")) {
    const ref = l.selectedAt ?? l.lastOpenedAt;
    const refMs = ref ? Date.parse(ref) : NaN;
    if (Number.isNaN(refMs) || nowMs - refMs < CLAIM_AUTO_RELEASE_MS) continue;
    const prevPostmanId = l.postmanId;
    const c = activeClaim(u, l.id);
    if (c) {
      c.status = "released";
      c.releasedAt = nowIso;
      c.releaseReason = "auto_expired_3w";
      u.put("claims", c);
    }
    l.status = "available";
    delete l.postmanId;
    delete l.selectedAt;
    delete l.lastOpenedAt;
    record(
      u,
      l,
      "system",
      "자동 포기",
      `${prevPostmanId ? `[${prevPostmanId}] ` : ""}3주 동안 답장이 작성되지 않아 편지함으로 자동 반환되었습니다.`,
    );
    u.put("letters", l);
    changed = true;
  }
  return changed;
}
function meeting(u: UnitOfWork) {
  const m = u.list("meetings", (m) => !m.finishedAt)[0];
  fail(m, "MVP_MEETING_NOT_OPEN");
  return m;
}
export function execute(
  u: UnitOfWork,
  name: keyof typeof commands,
  args: unknown,
  actor: string,
  expected: Record<string, number>,
) {
  const parsed = commands[name]?.safeParse(args);
  fail(parsed?.success, "INVALID_MVP_REQUEST");
  const a: any = parsed.data;
  const who = resolveActor(actor);
  fail(who, "MVP_UNKNOWN_ACTOR");
  if (["claim", "openLetter", "release", "submitReply"].includes(name))
    fail(who.role === "postman" && a.postmanId === actor, "MVP_ACTOR_MISMATCH");
  else if (name !== "intake") fail(who.role === "staff", "MVP_ACTOR_MISMATCH");
  if (
    (name === "classify" &&
      (a.quickReview ||
        (!a.manualReview &&
          new Set(a.ids).size > 1 &&
          a.decision === "normal"))) ||
    (name === "review" && (a.quickReview || new Set(a.ids).size > 1))
  ) {
    const table = name === "classify" ? "letters" : "replies";
    fail(
      a.decision === (name === "classify" ? "normal" : "pass"),
      "MVP_QUICK_REVIEW_INVALID",
    );
    for (const id of new Set<string>(a.ids)) {
      const e = requireEntity(u, table, id, expected),
        confirmation = a.quickReview?.[id];
      fail(
        confirmation?.confirmed &&
          confirmation.stamp ===
            reviewToken(id, u.rows[table].find((r) => r.id === id)!.revision),
        "MVP_RECONFIRM_LATEST_RESULT",
      );
      fail(
        ["completed", "skipped"].includes(e.processing.ocrStatus) &&
          e.processing.aiStatus === "completed" &&
          !e.processing.error &&
          !e.reviewPreference &&
          e.text.trim(),
        "MVP_QUICK_REVIEW_INVALID",
      );
      if (name === "classify")
        fail(
          e.analysis.kind === "normal" &&
            e.analysis.necessity === "needed" &&
            !e.analysis.riskSignals.length &&
            e.analysis.evidence.length,
          "MVP_QUICK_REVIEW_INVALID",
        );
      else
        fail(
          e.recommendation === "pass" && !e.issues.length && e.evidence.length,
          "MVP_QUICK_REVIEW_INVALID",
        );
    }
  }
  const get = (id: string) => requireEntity(u, "letters", id, expected);
  expireStaleClaims(u);
  if (name === "intake") {
    fail(
      who.role === "volunteer" || who.role === "staff",
      "MVP_ACTOR_MISMATCH",
    );
    const f = {
      id: randomUUID(),
      region: a.region,
      collectedAt: a.collectedAt,
      receivedAt: new Date().toISOString(),
      volunteer: a.volunteer,
    };
    u.put("folders", f);
    const letterIds = [];
    for (const entry of a.letters) {
      const l: any = {
        id: randomUUID(),
        code: "A-" + randomUUID().slice(0, 8).toUpperCase(),
        folderId: f.id,
        region: f.region,
        receivedAt: f.receivedAt,
        analysis: {
          kind: "awaiting",
          necessity: "unknown",
          confidence: null,
          evidence: [],
          riskSignals: [],
        },
        category: "기타",
        categoryConfirmed: false,
        status: "pending",
        memo: "",
        riskSignal: "",
        excludedPostmen: [],
        round: 1,
        history: [],
      };
      doc(u, l, entry.content);
      record(u, l, actor, "편지 접수");
      u.put("letters", l);
      letterIds.push(l.id);
    }
    return { folder: f, letterIds };
  }
  if (name === "classify") {
    for (const id of new Set<string>(a.ids)) {
      const l = get(id);
      fail(l.status === "pending");
      fail(
        a.decision === "hold" ||
          l.processing.aiStatus === "completed" ||
          (l.addressStatus === "missing" &&
            l.processing.aiStatus === "skipped") ||
          a.manualReview,
        "MVP_MANUAL_REVIEW_REQUIRED",
      );
      if (a.decision === "hold")
        fail(a.holdReason?.trim(), "MVP_REASON_REQUIRED");
      // Legacy category remains available to older clients; it is not staff classification.
      if (a.category && !l.category) l.category = a.category;
      if (a.keywords) {
        const before = l.keywords ?? [];
        if (JSON.stringify(before) !== JSON.stringify(a.keywords))
          record(
            u,
            l,
            actor,
            "카테고리 수정",
            JSON.stringify({ before, after: a.keywords }),
          );
        l.keywords = a.keywords;
        const primaryStandard = a.keywords
          .map((k: string) => normalizeSingleLetterCategory(k))
          .find(Boolean);
        if (primaryStandard) l.category = primaryStandard;
      }
      l.memo = a.memo;
      l.riskSignal = a.riskSignal;
      delete l.reviewResumedAt;
      if (a.decision === "hold") {
        l.status = "held";
        l.holdReason = a.holdReason;
        l.heldAt = new Date().toISOString();
        delete l.decision;
        delete l.discardedAt;
      } else {
        l.decision = a.decision;
        l.status =
          a.decision === "normal"
            ? "available"
            : a.decision === "risk"
              ? "meeting"
              : "discarded";
        if (a.decision === "discard") l.discardedAt = new Date().toISOString();
        else delete l.discardedAt;
      }
      record(u, l, actor, "직원 분류: " + a.decision, a.memo);
      u.put("letters", l);
    }
  } else if (name === "restoreDiscarded") {
    const l = get(a.id);
    fail(
      l.status === "discarded" && l.decision === "discard",
      "MVP_NOT_DISCARDED",
    );
    const at = l.discardedAt ? Date.parse(l.discardedAt) : NaN;
    fail(
      Number.isFinite(at) && Date.now() < discardExpiryAt(l.discardedAt!),
      "MVP_RESTORE_PERIOD_ENDED",
    );
    fail(
      !u.list("replies", (r) => r.letterId === l.id).length,
      "MVP_DISCARD_HAS_REPLY",
    );
    l.status = "pending";
    delete l.decision;
    delete l.discardedAt;
    record(u, l, actor, "휴지통에서 복원");
    u.put("letters", l);
  } else if (name === "updateHeld" || name === "resumeReview") {
    const l = get(a.id);
    fail(l.status === "held");
    if (name === "resumeReview") {
      l.status = "pending";
      l.reviewResumedAt = new Date().toISOString();
    } else {
      l.holdReason = a.reason;
      l.memo = a.memo;
    }
    record(u, l, actor, name);
    u.put("letters", l);
  } else if (name === "requestDetailedReview") {
    const table = a.target === "letter" ? "letters" : "replies",
      e = requireEntity(u, table, a.id, expected);
    fail(e.status === (table === "letters" ? "pending" : "review"));
    e.reviewPreference = {
      mode: "detailed",
      at: new Date().toISOString(),
      actor,
      reason: a.reason ?? "",
      inputVersion: e.version ?? 1,
    };
    record(u, e, actor, name);
    u.put(table, e);
  } else if (name === "claim") {
    const l = get(a.id);
    const activeUnwritten = u.list(
      "letters",
      (x) =>
        x.postmanId === actor &&
        ["claimed", "assignment_pending", "revision"].includes(x.status),
    ).length;
    fail(
      activeUnwritten < MAX_ACTIVE_POSTMAN_CLAIMS,
      "MVP_POSTMAN_CLAIM_LIMIT",
    );
    fail(
      (l.status === "available" ||
        (l.status === "meeting" && l.decision === "risk") ||
        pendingMeetingReply(u, l)) &&
        (l.decision === "normal" ||
          (l.decision === "risk" && actor === "시연 우체부 라")) &&
        !l.excludedPostmen.includes(actor) &&
        !activeClaim(u, l.id),
    );
    const now = new Date().toISOString();
    const c = {
      id: randomUUID(),
      letterId: l.id,
      postmanId: actor,
      status: "active",
      selectedAt: now,
      lastOpenedAt: now,
    };
    u.put("claims", c);
    l.postmanId = actor;
    l.selectedAt = c.selectedAt;
    l.lastOpenedAt = now;
    l.status = "claimed";
    record(u, l, actor, "우체부 선택");
    u.put("letters", l);
  } else if (name === "openLetter") {
    const l = get(a.id),
      c = activeClaim(u, l.id);
    if (c?.postmanId === actor && ["claimed", "revision"].includes(l.status)) {
      const now = new Date().toISOString();
      c.lastOpenedAt = now;
      u.put("claims", c);
      l.lastOpenedAt = now;
      u.put("letters", l);
    }
  } else if (name === "release") {
    const l = get(a.id),
      c = activeClaim(u, l.id);
    fail(c?.postmanId === actor && ["claimed", "revision"].includes(l.status));
    c.status = "released";
    u.put("claims", c);
    for (const reply of u.list(
      "replies",
      (r) => r.claimId === c.id && r.status === "revision",
    )) {
      reply.status = "rejected";
      record(u, reply, actor, "답장 포기");
      u.put("replies", reply);
    }
    l.status = "available";
    delete l.postmanId;
    delete l.selectedAt;
    delete l.lastOpenedAt;
    record(u, l, actor, "답장 포기");
    u.put("letters", l);
  } else if (name === "submitReply") {
    const l = get(a.id),
      c = activeClaim(u, l.id);
    fail(
      c?.postmanId === actor &&
        (l.decision === "normal" ||
          (l.decision === "risk" && actor === "시연 우체부 라")) &&
        ["claimed", "revision"].includes(l.status),
    );
    let reply = u.list(
      "replies",
      (r) => r.claimId === c.id && r.status === "revision",
    )[0];
    if (reply) {
      requireEntity(u, "replies", reply.id, expected);
      reply.previousVersions.push(
        structuredClone({ ...reply, previousVersions: undefined }),
      );
      reply.version++;
    } else
      reply = {
        id: randomUUID(),
        letterId: l.id,
        claimId: c.id,
        postmanId: actor,
        version: 1,
        previousVersions: [],
        history: [],
      };
    Object.assign(reply, {
      status: "review",
      submittedAt: new Date().toISOString(),
      recommendation: "analyzing",
      confidence: null,
      issues: [],
      evidence: [],
      rag: "",
      memo: "",
      message: "",
      feedbackIssues: [],
      evaluation: [],
    });
    delete reply.approvedVersion;
    delete reply.reviewPreference;
    doc(u, reply, a.content, true, l.documentId);
    c.status = "submitted";
    u.put("claims", c);
    l.status = "review";
    record(u, reply, actor, "답장 제출");
    u.put("replies", reply);
    u.put("reply_versions", {
      id: randomUUID(),
      replyId: reply.id,
      version: reply.version,
      documentId: reply.documentId,
      submittedAt: reply.submittedAt,
    });
    record(u, l, actor, "답장 제출");
    u.put("letters", l);
    return reply;
  } else if (name === "review") {
    if (a.decision === "revision")
      fail(a.message.trim(), "MVP_FEEDBACK_REQUIRED");
    for (const id of new Set<string>(a.ids)) {
      const reply = requireEntity(u, "replies", id, expected),
        l = get(reply.letterId),
        c = activeClaim(u, l.id);
      fail(
        reply.status === "review" &&
          l.status === "review" &&
          c?.postmanId === reply.postmanId,
      );
      if (a.versions[id] !== reply.version)
        throw new ConflictException("MVP_VERSION_CONFLICT");
      fail(
        reply.processing.aiStatus === "completed" ||
          (a.manualReview && a.evaluation.length === 4),
        "MVP_MANUAL_REVIEW_REQUIRED",
      );
      if (a.ids.length > 1)
        fail(
          a.decision === "pass" &&
            reply.recommendation === "pass" &&
            reply.processing.aiStatus === "completed",
        );
      Object.assign(reply, {
        memo: a.memo,
        message: a.decision === "revision" ? a.message.trim() : a.message,
        feedbackIssues: a.issues,
        evaluation: a.evaluation,
        status:
          a.decision === "pass"
            ? "shipping"
            : a.decision === "revision"
              ? "revision"
              : "rejected",
      });
      if (a.decision === "pass") reply.approvedVersion = reply.version;
      c.status =
        a.decision === "pass"
          ? "completed"
          : a.decision === "revision"
            ? "revision"
            : "rejected";
      l.status =
        a.decision === "pass"
          ? "shipping"
          : a.decision === "revision"
            ? "revision"
            : "available";
      if (a.decision === "reject") {
        l.excludedPostmen.push(reply.postmanId);
        delete l.postmanId;
        delete l.selectedAt;
      }
      record(u, reply, actor, "직원 검수: " + a.decision, a.message);
      record(u, l, actor, "직원 검수: " + a.decision);
      u.put("claims", c);
      u.put("replies", reply);
      u.put("letters", l);
    }
  } else if (name === "acknowledgeIntake") {
    let receipt = u.list("receipts", (r) => r.actor === actor)[0] ?? {
      id: randomUUID(),
      actor,
      folderIds: [],
      replyVersions: {},
    };
    for (const f of a.folders) {
      fail(u.get("folders", f.id), "MVP_NOT_FOUND");
      if (!receipt.folderIds.includes(f.id)) receipt.folderIds.push(f.id);
    }
    for (const e of a.replies) {
      const reply = u.get("replies", e.id);
      fail(reply && e.version <= reply.version);
      receipt.replyVersions[e.id] = Math.max(
        receipt.replyVersions[e.id] ?? 0,
        e.version,
      );
    }
    u.put("receipts", receipt);
  } else if (name === "startMeeting") {
    fail(
      !u.list("meetings", (m) => !m.finishedAt).length,
      "MVP_MEETING_ALREADY_OPEN",
    );
    const ls = u.list("letters", (l) => l.status === "meeting");
    fail(ls.length, "MVP_NO_MEETING_ITEMS");
    u.put("meetings", {
      id: randomUUID(),
      startedAt: new Date().toISOString(),
      letterIds: ls.map((l) => l.id),
      decisions: {},
      rounds: Object.fromEntries(ls.map((l) => [l.id, l.round])),
    });
  } else if (name === "saveMeeting") {
    const m = meeting(u);
    fail(m.letterIds.includes(a.letterId));
    if (a.decision.action === "재논의")
      fail(a.decision.reason.trim() && a.decision.todo.trim());
    m.decisions[a.letterId] = a.decision;
    u.put("meetings", m);
  } else if (name === "finishMeeting") {
    const m = meeting(u);
    for (const id of m.letterIds) {
      const l = get(id);
      fail(l.status === "meeting");
      const d = m.decisions[id];
      if (!d) continue;
      if (d.action === "재논의") l.round++;
      else if (d.action === "일반 편지로 전환") {
        l.status = "available";
        l.decision = "normal";
      } else if (["전문 상담가 답장", "외부 기관 연계"].includes(d.action)) {
        l.status = "available";
        l.decision = "risk";
      } else l.status = "resolved";
      record(u, l, actor, "회의 결정", JSON.stringify(d));
      u.put("letters", l);
    }
    m.finishedAt = new Date().toISOString();
    u.put("meetings", m);
  } else if (name === "recordMeeting") {
    fail(
      !u.list("meetings", (m) => !m.finishedAt).length,
      "MVP_MEETING_ALREADY_OPEN",
    );
    const l = get(a.letterId);
    fail(l.status === "meeting", "MVP_NOT_MEETING_ITEM");
    const d = a.decision;
    const now = new Date().toISOString();
    u.put("meetings", {
      id: randomUUID(),
      startedAt: now,
      finishedAt: now,
      letterIds: [l.id],
      decisions: { [l.id]: d },
      rounds: { [l.id]: l.round },
    });
    if (d.action === "재논의") l.round++;
    else if (d.action === "일반 편지로 전환") {
      l.status = "available";
      l.decision = "normal";
    } else if (["전문 상담가 답장", "외부 기관 연계"].includes(d.action)) {
      l.status = "available";
      l.decision = "risk";
    } else l.status = "resolved";
    record(u, l, actor, "회의 결정", JSON.stringify(d));
    u.put("letters", l);
  } else if (name === "retry") {
    const entity = requireEntity(
      u,
      a.target === "letter" ? "letters" : "replies",
      a.id,
      expected,
    );
    fail(["pending", "review", "held"].includes(entity.status));
    const document = u.get<MvpDocument>("documents", entity.documentId)!;
    const failed = u.list<MvpRun>(
      "runs",
      (r) =>
        r.documentId === document.id &&
        ["failed", "blocked"].includes(r.status),
    );
    fail(failed.length, "MVP_NOT_RETRYABLE");
    for (const run of failed) {
      run.status = "queued";
      (run as any).generation = ((run as any).generation ?? 1) + 1;
      (run as any).autoRetries = 0;
      delete run.error;
      delete run.leaseToken;
      delete run.leaseUntil;
      u.put("runs", run);
    }
    entity.processing.error = "";
    entity.processing.aiStatus = "pending";
    if (failed.some((r) => r.kind === "ocr")) {
      delete document.ocrJobId;
      document.status = "queued";
      entity.processing.ocrStatus = "pending";
      u.put("documents", document);
    }
    u.put(a.target === "letter" ? "letters" : "replies", entity);
  }
  return null;
}

export const reviewToken = (id: string, revision: number) =>
  hash({ id, revision });
