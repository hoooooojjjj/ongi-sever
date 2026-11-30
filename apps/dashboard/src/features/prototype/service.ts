/** Frontend application ports, not HTTP endpoints or published server DTOs. */
import type {
  BatchInput,
  BatchReceipt,
  Category,
  DemoState,
  Folder,
  IntakeReceipt,
  Letter,
  MeetingDecision,
  Page,
  Reply,
  ReviewConfirmation,
} from "./model";
import type { ProcessingJob, ProcessingTarget } from "./processing-model";

export interface ClassifyLetterInput {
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
export interface ReviewReplyInput {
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
export interface LetterSelectionInput {
  id: string;
  postmanId: string;
}
export interface SubmitReplyInput extends LetterSelectionInput {
  pages: Page[];
  guidelines: boolean;
}
export interface DetailedReviewInput {
  target: ProcessingTarget;
  id: string;
  reason?: string;
}
export interface PrototypeProcessingService {
  getStatus(target: ProcessingTarget, id: string): ProcessingJob | undefined;
  subscribeStatus(
    target: ProcessingTarget,
    id: string,
    listener: () => void,
  ): () => void;
  getError(): string;
  subscribeErrors(listener: () => void): () => void;
  /** Observe processing changes; an API adapter must not start AI/OCR here. */
  start(): () => void;
  /** Reconnect observation, independently from the explicit retry operation. */
  resume(): void;
  retry(input: { target: ProcessingTarget; id: string }): Promise<void>;
}
export interface PrototypeRecoveryService {
  getError(): string;
  getWarning(): string;
  /** Read/recover only; never replaces unreadable data. */
  refresh(): Promise<void>;
}
/** Demo-only actions. Never map these to production reset/AI execution APIs. */
export interface PrototypeDemoTools {
  importLetters(): Promise<void>;
  importReplies(): Promise<void>;
  advanceTime(days: number): Promise<void>;
  /** UI must obtain explicit confirmation, including from the recovery screen. */
  reset(): Promise<void>;
}
export interface PrototypeDataService {
  /** Stable cached snapshot, replaced only when state changes. No network here. */
  getSnapshot(): DemoState;
  subscribe(listener: () => void): () => void;
  /** Unacknowledged items from the same cached snapshot used by the UI. */
  getNewIntake(): { folders: Folder[]; replies: Reply[] };
  recovery: PrototypeRecoveryService;
  processing: PrototypeProcessingService;
  demo: PrototypeDemoTools;
  uploadBatch(input: BatchInput): Promise<BatchReceipt>;
  listFolders(): Promise<Folder[]>;
  loadNewLetters(): Promise<{
    folders: Folder[];
    letters: Letter[];
    receipt: IntakeReceipt;
  }>;
  getLetter(id: string): Promise<Letter | undefined>;
  /** Compatibility alias for processing.getStatus. Read only. */
  getProcessingStatus: PrototypeProcessingService["getStatus"];
  classify(input: ClassifyLetterInput): Promise<void>;
  updateHeld(input: {
    id: string;
    reason: string;
    memo: string;
  }): Promise<void>;
  resumeReview(id: string): Promise<void>;
  restoreDiscarded(id: string): Promise<void>;
  requestDetailedReview(input: DetailedReviewInput): Promise<void>;
  listAvailableLetters(account: string): Promise<Letter[]>;
  requestLetter(input: LetterSelectionInput): Promise<void>;
  openLetter(input: LetterSelectionInput): Promise<void>;
  releaseLetter(input: LetterSelectionInput): Promise<void>;
  submitReply(input: SubmitReplyInput): Promise<Reply>;
  loadNewReplies(): Promise<{ replies: Reply[]; receipt: IntakeReceipt }>;
  acknowledgeIntake(receipt: IntakeReceipt): Promise<void>;
  reviewReply(input: ReviewReplyInput): Promise<void>;
  startMeeting(): Promise<void>;
  saveMeetingDecision(input: {
    letterId: string;
    decision: MeetingDecision;
  }): Promise<void>;
  finishMeeting(): Promise<void>;
  recordMeetingDecision(input: {
    letterId: string;
    decision: MeetingDecision;
  }): Promise<void>;
}
