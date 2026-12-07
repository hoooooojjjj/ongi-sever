import { createId } from "../../shared/id";
/** Browser-only demonstration models. These are not a published HTTP contract. */
import type { ProcessingJob, ProcessingTarget } from "./processing-model";
import { needsDirectReview } from "./processing-model";
export type Role = "volunteer" | "staff" | "postman";
export const categories = [
  "학업 및 학교생활",
  "진로 및 취업",
  "직장 및 사회생활",
  "건강",
  "가족",
  "연애 및 이별",
  "친구 및 대인관계",
  "감정 및 마음건강",
  "경제 및 생활",
  "상실·애도",
  "기타",
] as const;
export type Category = (typeof categories)[number];

const LEGACY_CATEGORY_MAP: Record<string, Category> = {
  학교: "학업 및 학교생활",
  진로: "진로 및 취업",
  관계: "친구 및 대인관계",
  인간관계: "친구 및 대인관계",
  "상실 및 애도": "상실·애도",
  "상실/애도": "상실·애도",
};

/** Maps legacy category names to standard categories while preserving custom staff labels. */
export function normalizeCategoryLabel(value?: string | null): string {
  const cleaned = (value ?? "").replace(/\s+/g, " ").trim();
  if (!cleaned) return "기타";
  if (cleaned in LEGACY_CATEGORY_MAP) return LEGACY_CATEGORY_MAP[cleaned];
  return cleaned;
}

export function toStandardCategory(value?: string | null): Category | null {
  const normalized = normalizeCategoryLabel(value);
  return (categories as readonly string[]).includes(normalized)
    ? (normalized as Category)
    : null;
}
export type LetterStatus =
  | "pending"
  | "held"
  | "available"
  | "assignment_pending"
  | "claimed"
  | "review"
  | "revision"
  | "shipping"
  | "meeting"
  | "resolved"
  | "discarded";
export type AnalysisKind =
  | "normal"
  | "risk"
  | "unreadable"
  | "unnecessary"
  | "undetermined"
  | "awaiting";
export interface Page {
  id: string;
  name: string;
  src: string;
}
export interface HistoryEntry {
  at: string;
  action: string;
  actor: string;
  note: string;
}
export interface RagReference {
  id: string;
  sourceType: "official_guideline" | "academic_case" | "staff_confirmed_case";
  riskDomain: string;
  polarity: "risk_indicator" | "boundary_non_risk";
  title: string;
  sourceOrg: string;
  sourceTitle: string;
  sourceUrl?: string | null;
  summary: string;
  decisionPoint: string;
  appliedSummary?: string;
  similarity: number;
}
export type RiskTier = "immediate_crisis" | "mental_health_review" | "none";
export type RiskChecklistStatus = "detected" | "unclear" | "none";
export type RiskProtectiveFactorStatus = "present" | "limited" | "none";
export interface RiskChecklist {
  suicidalThought: RiskChecklistStatus;
  suicidalIntent: RiskChecklistStatus;
  specificPlan: RiskChecklistStatus;
  pastHistory: RiskChecklistStatus;
  depressionHopelessness: RiskChecklistStatus;
  socialIsolation: RiskChecklistStatus;
  mentalHealthProblem: RiskChecklistStatus;
  protectiveFactors: RiskProtectiveFactorStatus;
  harmToOthers: RiskChecklistStatus;
}
export interface Analysis {
  kind: AnalysisKind;
  necessity: "needed" | "unnecessary" | "unknown";
  confidence: number | null;
  /** Retained legacy illustrative number, never displayed as model confidence. */
  sampleConfidence?: number;
  summary?: string;
  riskTier?: RiskTier;
  riskChecklist?: RiskChecklist;
  evidence: string[];
  evidenceReasons?: Record<string, string>;
  evidenceReferences?: Record<string, RagReference>;
  ragReferences?: RagReference[];
  riskSignals: string[];
}
export interface ReviewPreference {
  mode: "detailed";
  at: string;
  actor: string;
  reason: string;
  inputVersion: number;
}
/** Demo attestation to the exact result shown; not an authentication token. */
export interface ReviewConfirmation {
  stamp: string;
  confirmed: boolean;
}
export type AddressStatus = "extracted" | "missing" | "unchecked";
export interface LetterDisplayIndex {
  title: string;
  letterCode: string;
  replyCode: string;
}
export interface Letter {
  reviewToken?: string;
  reviewPreference?: ReviewPreference;
  processing: ProcessingJob;
  id: string;
  /** Extracted return address and postal code from Gemini OCR, linked 1:1 to letter.id. */
  senderAddress?: string;
  senderPostalCode?: string;
  senderEmail?: string;
  addressStatus?: AddressStatus;
  displayIndex?: LetterDisplayIndex;
  folderId: string;
  pages: Page[];
  region: string;
  receivedAt: string;
  text: string;
  analysis: Analysis;
  category: Category;
  /** 주제 키워드는 OCR에서 추출한 AI 제안이다. */
  keywords?: string[];
  status: LetterStatus;
  decision?: "normal" | "risk" | "discard";
  /** Set only when staff confirms disposal; legacy entries without this date are not purged. */
  discardedAt?: string;
  memo: string;
  riskSignal: string;
  holdReason?: string;
  heldAt?: string;
  /** Explicitly resumed manual review, independent of technical processing. */
  reviewResumedAt?: string;
  postmanId?: string;
  selectedAt?: string;
  lastOpenedAt?: string;
  /** Legacy compatibility field; never used as a staff approval requirement. */
  assignedAt?: string;
  excludedPostmen: string[];
  round: number;
  history: HistoryEntry[];
}
export interface Folder {
  id: string;
  region: string;
  collectedAt: string;
  receivedAt: string;
  volunteer: string;
  submissionKey?: string;
}
export type Recommendation =
  "unreadable" | "rewrite" | "pass" | "undetermined" | "analyzing";
export type ReplyStatus = "review" | "revision" | "rejected" | "shipping";
export interface Reply {
  reviewToken?: string;
  reviewPreference?: ReviewPreference;
  processing: ProcessingJob;
  id: string;
  letterId: string;
  postmanId: string;
  pages: Page[];
  text: string;
  submittedAt: string;
  status: ReplyStatus;
  recommendation: Recommendation;
  confidence: number | null;
  sampleConfidence?: number;
  issues: string[];
  evidence: string[];
  rag: string;
  memo: string;
  message: string;
  feedbackIssues: string[];
  history: HistoryEntry[];
  version: number;
  evaluation: boolean[];
  previousVersions: ReplyVersion[];
  approvedVersion?: number;
}
export type ReplyVersion = Pick<
  Reply,
  | "version"
  | "pages"
  | "text"
  | "submittedAt"
  | "recommendation"
  | "confidence"
  | "issues"
  | "evidence"
  | "rag"
  | "memo"
  | "message"
  | "feedbackIssues"
  | "evaluation"
  | "status"
  | "processing"
  | "reviewPreference"
>;
export const meetingActions = [
  "전문 상담가 답장",
  "외부 기관 연계",
  "일반 편지로 전환",
  "재논의",
] as const;
export type MeetingAction = (typeof meetingActions)[number];
export interface MeetingDecision {
  action: MeetingAction;
  assignee: string;
  memo: string;
  reason: string;
  todo: string;
}
export interface Meeting {
  id: string;
  startedAt: string;
  finishedAt?: string;
  letterIds: string[];
  decisions: Record<string, MeetingDecision>;
  rounds: Record<string, number>;
}
export interface DemoState {
  version: 3;
  now: string;
  folders: Folder[];
  letters: Letter[];
  replies: Reply[];
  meetings: Meeting[];
  imports: string[];
  inbox: { folderIds: string[]; replyVersions: Record<string, number> };
}
export interface IntakeReceipt {
  folders: { id: string; receivedAt: string }[];
  replies: { id: string; version: number }[];
}
export interface BatchReceipt {
  folder: Folder;
  letterIds: string[];
}
export function batchKey(input: BatchInput) {
  return (
    "batch:" +
    input.letters
      .map((l) => l.id)
      .sort()
      .join(",")
  );
}
export interface LetterDraft {
  id: string;
  pages: Page[];
}
export function createLetterDraft(pages: Page[], id?: string): LetterDraft {
  return {
    id: id ?? "A-" + createId().slice(0, 8).toUpperCase(),
    pages,
  };
}
export interface BatchInput {
  region: string;
  collectedAt: string;
  volunteer: string;
  letters: LetterDraft[];
}
export type Command =
  | { type: "uploadBatch"; input: BatchInput }
  | { type: "importLetters" }
  | { type: "importReplies" }
  | { type: "acknowledgeIntake"; receipt: IntakeReceipt }
  | {
      type: "requestDetailedReview";
      target: ProcessingTarget;
      id: string;
      reason?: string;
    }
  | {
      type: "classify";
      ids: string[];
      decision: "normal" | "risk" | "discard" | "hold";
      category?: Category;
      keywords?: string[];
      memo?: string;
      riskSignal?: string;
      manualReview?: boolean;
      holdReason?: string;
      quickReview?: Record<string, ReviewConfirmation>;
    }
  | { type: "updateHeld"; id: string; reason: string; memo: string }
  | { type: "resumeReview"; id: string }
  | { type: "restoreDiscarded"; id: string }
  | { type: "claim"; id: string; postmanId: string }
  | { type: "openLetter"; id: string; postmanId: string }
  | { type: "assign"; id: string; postmanId: string; approve: boolean }
  | { type: "release"; id: string; postmanId: string }
  | {
      type: "submitReply";
      id: string;
      postmanId: string;
      pages: Page[];
      guidelines: boolean;
    }
  | {
      type: "review";
      ids: string[];
      decision: "pass" | "revision" | "reject";
      memo: string;
      message: string;
      issues: string[];
      evaluation: boolean[];
      versions: Record<string, number>;
      manualReview?: boolean;
      quickReview?: Record<string, ReviewConfirmation>;
    }
  | { type: "startMeeting" }
  | { type: "saveMeeting"; letterId: string; decision: MeetingDecision }
  | { type: "finishMeeting" }
  | { type: "recordMeeting"; letterId: string; decision: MeetingDecision }
  | { type: "advanceTime"; days: number }
  | {
      type: "processingTick";
      target: ProcessingTarget;
      id: string;
      jobId: string;
      inputVersion: number;
      at: number;
    }
  | { type: "retryProcessing"; target: ProcessingTarget; id: string }
  | { type: "reset" };
export const statusLabels: Record<LetterStatus | ReplyStatus, string> = {
  pending: "검토 대기",
  held: "보류",
  available: "답장할 편지 선택 가능",
  assignment_pending: "이전 선택 정보 확인 필요",
  claimed: "작성 중",
  review: "검수 중",
  revision: "수정 요청",
  shipping: "발송 대기",
  meeting: "회의 안건",
  resolved: "대응 결정 완료",
  discarded: "직원 확정 · 답장 불필요",
  rejected: "반려",
};
export const analysisLabels: Record<AnalysisKind | Recommendation, string> = {
  normal: "일반",
  risk: "고위험 의심",
  unreadable: "판독 불가",
  unnecessary: "답장 불필요 검토 추천",
  rewrite: "재작성 검토",
  pass: "통과 추천",
  analyzing: "AI 분석 중 (모의)",
  awaiting: "분석 결과 대기",
  undetermined: "판단 보류 · 직접 확인",
};
export function pending(l: Letter) {
  return l.status === "pending";
}
export function priority(l: Letter) {
  return (
    pending(l) &&
    (!!l.reviewPreference ||
      needsDirectReview(l.processing) ||
      ["risk", "unreadable", "unnecessary", "undetermined"].includes(
        l.analysis.kind,
      ) ||
      l.analysis.necessity === "unnecessary")
  );
}
export function canReadAssignedLetter(l: Letter, account: string) {
  return (
    l.postmanId === account &&
    (l.decision === "normal" ||
      (l.decision === "risk" && account === "시연 우체부 라")) &&
    ["claimed", "review", "revision", "shipping"].includes(l.status)
  );
}
export function daysLeft(l: Pick<Letter, "receivedAt">, now: string) {
  return Math.max(
    0,
    Math.ceil(
      (Date.parse(l.receivedAt) + 7 * 86400000 - Date.parse(now)) / 86400000,
    ),
  );
}
export function waitingDays(l: Letter, now: string) {
  return Math.max(
    0,
    Math.floor((Date.parse(now) - Date.parse(l.receivedAt)) / 86400000),
  );
}
/** Compatibility for meeting reply decisions stored as resolved by older clients. */
export function isPendingMeetingReply(s: DemoState, l: Letter) {
  if (l.status !== "resolved" || l.decision !== "risk" || l.postmanId)
    return false;
  if (s.meetings.some((m) => !m.finishedAt && m.letterIds.includes(l.id)))
    return false;
  const latest = s.meetings
    .filter((m) => m.finishedAt && m.decisions[l.id])
    .sort((a, b) => b.finishedAt!.localeCompare(a.finishedAt!))[0];
  return ["전문 상담가 답장", "외부 기관 연계"].includes(
    latest?.decisions[l.id].action ?? "",
  );
}
export function availableLetters(s: DemoState, postmanId: string) {
  return s.letters.filter(
    (l) =>
      (l.status === "available" ||
        (l.status === "meeting" && l.decision === "risk") ||
        isPendingMeetingReply(s, l)) &&
      (l.decision === "normal" ||
        (l.decision === "risk" && postmanId === "시연 우체부 라")) &&
      !l.excludedPostmen.includes(postmanId),
  );
}
export function reviewOrder(a: Reply, b: Reply) {
  const order: Recommendation[] = [
    "unreadable",
    "rewrite",
    "pass",
    "analyzing",
  ];
  return (
    Number(needsDirectReview(b.processing)) -
      Number(needsDirectReview(a.processing)) ||
    order.indexOf(a.recommendation) - order.indexOf(b.recommendation) ||
    (b.confidence ?? 0) - (a.confidence ?? 0)
  );
}

export function newIntake(s: DemoState) {
  return {
    folders: s.folders.filter((f) => !s.inbox.folderIds.includes(f.id)),
    replies: s.replies.filter(
      (r) => r.version > (s.inbox.replyVersions[r.id] ?? 0),
    ),
  };
}
