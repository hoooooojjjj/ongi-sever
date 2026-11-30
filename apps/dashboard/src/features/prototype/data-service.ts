import { availableLetters, batchKey } from "./model";
import { newIntake } from "./model";
export { newIntake } from "./model";
import type { PrototypeRepository } from "./repository";
import type { ProcessingSource } from "./mock-processing-service";
import type { PrototypeDataService } from "./service";
export type { PrototypeDataService } from "./service";

/** Mock adapter: translates application methods to private repository commands. */
export function createPrototypeDataService(
  repository: PrototypeRepository,
  processing: ProcessingSource,
): PrototypeDataService {
  async function snapshot() {
    await repository.refresh();
    return repository.getSnapshot();
  }
  return {
    getSnapshot: () => repository.getSnapshot(),
    subscribe: (listener) => repository.subscribe(listener),
    getNewIntake: () => newIntake(repository.getSnapshot()),
    recovery: {
      getError: () => repository.getStorageError(),
      getWarning: () => repository.storageWarning,
      refresh: () => repository.refresh(),
    },
    processing: {
      getStatus: (...args) => processing.getStatus(...args),
      subscribeStatus: (...args) => processing.subscribeStatus(...args),
      getError: () => processing.getError(),
      subscribeErrors: (listener) => processing.subscribeErrors(listener),
      start: () => processing.start(),
      resume: () => processing.resume(),
      retry: (input) =>
        repository.execute({ type: "retryProcessing", ...input }),
    },
    demo: {
      importLetters: () => repository.execute({ type: "importLetters" }),
      importReplies: () => repository.execute({ type: "importReplies" }),
      advanceTime: (days) => repository.execute({ type: "advanceTime", days }),
      reset: () => repository.execute({ type: "reset" }),
    },
    async uploadBatch(input) {
      await repository.execute({ type: "uploadBatch", input });
      const s = repository.getSnapshot(),
        folder = s.folders.find((f) => f.submissionKey === batchKey(input));
      if (!folder)
        throw new Error(
          "이전 접수 묶음입니다. 직원 접수 현황에서 기존 접수 ID를 확인해 주세요.",
        );
      return {
        folder,
        letterIds: s.letters
          .filter((l) => l.folderId === folder.id)
          .map((l) => l.id),
      };
    },
    async listFolders() {
      return (await snapshot()).folders;
    },
    async loadNewLetters() {
      const s = await snapshot(),
        folders = newIntake(s).folders;
      return {
        folders,
        letters: s.letters.filter((l) =>
          folders.some((f) => f.id === l.folderId),
        ),
        receipt: {
          folders: folders.map((f) => ({ id: f.id, receivedAt: f.receivedAt })),
          replies: [],
        },
      };
    },
    async getLetter(id) {
      return (await snapshot()).letters.find((l) => l.id === id);
    },
    getProcessingStatus: (...args) => processing.getStatus(...args),
    classify: (input) => repository.execute({ type: "classify", ...input }),
    updateHeld: (input) => repository.execute({ type: "updateHeld", ...input }),
    resumeReview: (id) => repository.execute({ type: "resumeReview", id }),
    restoreDiscarded: (id) =>
      repository.execute({ type: "restoreDiscarded", id }),
    requestDetailedReview: (input) =>
      repository.execute({ type: "requestDetailedReview", ...input }),
    async listAvailableLetters(account) {
      return availableLetters(await snapshot(), account);
    },
    requestLetter: (input) => repository.execute({ type: "claim", ...input }),
    openLetter: (input) => repository.execute({ type: "openLetter", ...input }),
    releaseLetter: (input) => repository.execute({ type: "release", ...input }),
    async submitReply(input) {
      await repository.execute({ type: "submitReply", ...input });
      const reply = repository
        .getSnapshot()
        .replies.find(
          (r) =>
            r.letterId === input.id &&
            r.postmanId === input.postmanId &&
            r.status === "review",
        );
      if (!reply)
        throw new Error(
          "제출 결과를 확인하지 못했습니다. 내 답장에서 다시 확인해 주세요.",
        );
      return reply;
    },
    async loadNewReplies() {
      const replies = newIntake(await snapshot()).replies;
      return {
        replies,
        receipt: {
          folders: [],
          replies: replies.map((r) => ({ id: r.id, version: r.version })),
        },
      };
    },
    acknowledgeIntake: (receipt) =>
      receipt.folders.length || receipt.replies.length
        ? repository.execute({ type: "acknowledgeIntake", receipt })
        : Promise.resolve(),
    reviewReply: (input) => repository.execute({ type: "review", ...input }),
    startMeeting: () => repository.execute({ type: "startMeeting" }),
    saveMeetingDecision: (input) =>
      repository.execute({ type: "saveMeeting", ...input }),
    finishMeeting: () => repository.execute({ type: "finishMeeting" }),
    recordMeetingDecision: (input) =>
      repository.execute({ type: "recordMeeting", ...input }),
  };
}
