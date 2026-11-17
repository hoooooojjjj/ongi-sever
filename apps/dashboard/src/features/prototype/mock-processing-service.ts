import type { PrototypeRepository } from "./repository";
import type { ProcessingJob, ProcessingTarget } from "./processing-model";
import { nextProcessingAt } from "./processing-model";
/** Read/event boundary: an HTTP polling, SSE or WebSocket adapter can replace this. */
export interface ProcessingSource {
  getStatus(target: ProcessingTarget, id: string): ProcessingJob | undefined;
  subscribeStatus(
    target: ProcessingTarget,
    id: string,
    listener: () => void,
  ): () => void;
  start(): () => void;
  resume(): void;
  getError(): string;
  subscribeErrors(listener: () => void): () => void;
}
export interface ProcessingClock {
  now(): number;
  setTimer(callback: () => void, delay: number): unknown;
  clearTimer(handle: unknown): void;
}
const browserClock: ProcessingClock = {
  now: Date.now,
  setTimer: (cb, ms) => setTimeout(cb, ms),
  clearTimer: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
};
export function createMockProcessingService(
  repository: PrototypeRepository,
  clock: ProcessingClock = browserClock,
): ProcessingSource {
  let running = false;
  let pumping = false;
  let timer: unknown;
  let unsubscribe: (() => void) | undefined;
  let error = "";
  const errorListeners = new Set<() => void>();
  const setError = (next: string) => {
    error = next;
    errorListeners.forEach((fn) => fn());
  };
  const jobs = () => {
    const s = repository.getSnapshot();
    return [
      ...s.letters.map((l) => ({
        target: "letter" as const,
        id: l.id,
        processing: l.processing,
      })),
      ...s.replies.map((r) => ({
        target: "reply" as const,
        id: r.id,
        processing: r.processing,
      })),
    ];
  };
  function schedule() {
    if (timer !== undefined) {
      clock.clearTimer(timer);
      timer = undefined;
    }
    if (!running || pumping || error) return;
    const now = clock.now();
    const due = jobs()
      .map((x) => nextProcessingAt(x.processing, now))
      .filter((at): at is number => at !== null);
    if (due.length)
      timer = clock.setTimer(
        () => {
          timer = undefined;
          void pump();
        },
        Math.max(0, Math.min(...due) - now),
      );
  }
  async function pump() {
    if (!running || pumping) return;
    pumping = true;
    try {
      const at = clock.now();
      const due = jobs().filter((x) => {
        const next = nextProcessingAt(x.processing, at);
        return next !== null && next <= at;
      });
      for (const x of due) {
        if (!running) break;
        await repository.execute({
          type: "processingTick",
          target: x.target,
          id: x.id,
          jobId: x.processing.id,
          inputVersion: x.processing.inputVersion,
          at,
        });
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "가상 처리 연결이 중단되었습니다.",
      );
    } finally {
      pumping = false;
      schedule();
    }
  }
  const wake = () => schedule();
  function stop() {
    running = false;
    unsubscribe?.();
    unsubscribe = undefined;
    if (timer !== undefined) clock.clearTimer(timer);
    timer = undefined;
    if (typeof document !== "undefined")
      document.removeEventListener("visibilitychange", wake);
  }
  return {
    getStatus(target, id) {
      const s = repository.getSnapshot();
      return (target === "letter" ? s.letters : s.replies).find(
        (x) => x.id === id,
      )?.processing;
    },
    subscribeStatus(target, id, listener) {
      let last = this.getStatus(target, id);
      return repository.subscribe(() => {
        const next = this.getStatus(target, id);
        if (JSON.stringify(next) !== JSON.stringify(last)) {
          last = next;
          listener();
        }
      });
    },
    start() {
      if (!running) {
        running = true;
        unsubscribe = repository.subscribe(schedule);
        if (typeof document !== "undefined")
          document.addEventListener("visibilitychange", wake);
        schedule();
      }
      return stop;
    },
    resume() {
      setError("");
      schedule();
    },
    getError: () => error,
    subscribeErrors(fn) {
      errorListeners.add(fn);
      return () => {
        errorListeners.delete(fn);
      };
    },
  };
}
