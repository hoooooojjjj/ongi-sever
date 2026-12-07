export type OcrStatus =
  "pending" | "processing" | "completed" | "failed" | "unreadable" | "skipped";
export type AiStatus =
  "pending" | "processing" | "completed" | "failed" | "skipped";
export type ProcessingTarget = "letter" | "reply";
export type MockScenario =
  "success" | "unreadable" | "ocr_failed" | "ai_failed";
export interface ProcessingJob {
  id: string;
  inputVersion: number;
  sampleIndex: number;
  scenario: MockScenario;
  attempt: number;
  queuedAt: number;
  ocrStartedAt: number;
  ocrFinishedAt: number;
  aiStartedAt: number;
  aiFinishedAt: number;
  ocrStatus: OcrStatus;
  aiStatus: AiStatus;
  updatedAt: number;
  error: string;
}
export type Role = "volunteer" | "staff" | "postman";
export type Category = "학교" | "가족" | "진로" | "관계" | "건강" | "기타";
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
  folderId: string;
  pages: Page[];
  region: string;
  receivedAt: string;
  text: string;
  keywords?: string[];
  senderAddress?: string;
  senderPostalCode?: string;
  addressStatus?: AddressStatus;
  displayIndex?: LetterDisplayIndex;
  analysis: Analysis;
  category: Category;
  status: LetterStatus;
  decision?: "normal" | "risk" | "discard";
  discardedAt?: string;
  memo: string;
  riskSignal: string;
  holdReason?: string;
  heldAt?: string;
  /** Explicitly resumed manual review, independent of technical processing. */
  reviewResumedAt?: string;
  postmanId?: string;
  selectedAt?: string;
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
export type MeetingAction =
  "전문 상담가 답장" | "외부 기관 연계" | "일반 편지로 전환" | "재논의";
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
export interface LetterDraft {
  id: string;
  pages: Page[];
}
export interface BatchInput {
  region: string;
  collectedAt: string;
  volunteer: string;
  letters: LetterDraft[];
}

export interface MvpDocument {
  id: string;
  letterId?: string;
  replyId?: string;
  version: number;
  source: "image" | "temporary_text";
  status: "queued" | "processing" | "completed" | "failed";
  pages: {
    id: string;
    name: string;
    path?: string;
    text: string;
    quality: string;
    warnings: string[];
    uncertain: { quote: string; note: string }[];
  }[];
  contentHash?: string;
  ocrJobId?: string;
  originalDocumentId?: string;
}
export type MvpRunKind = "ocr" | "risk" | "replyNecessity" | "rewrite";
export interface MvpRun {
  id: string;
  documentId: string;
  originalDocumentId?: string;
  kind: MvpRunKind;
  status: "queued" | "running" | "completed" | "failed" | "blocked";
  leaseToken?: string;
  leaseUntil?: string;
  attempt: number;
  error?: string;
  output?: {
    analyzer: Record<string, unknown>;
    keywords?: string[];
    result: {
      recommendation: string;
      summary: string;
      confidence: null;
      evidence: Record<string, unknown>[];
      ragReferences?: RagReference[];
      checks?: {
        criterionId: string;
        status: string;
        explanation?: string;
        evidence: Record<string, unknown>[];
      }[];
    };
  };
}
export interface MvpEnvelope {
  state: DemoState;
  versions: Record<string, number>;
  runs: MvpRun[];
  documents: MvpDocument[];
  actors: { id: string; role: Role; name: string }[];
}
