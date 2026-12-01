import type { Command, DemoState } from "./model";
import { initialState } from "./fixtures";
import { applyCommand } from "./transitions";
import { migrateDemoState } from "./migrations";
import { purgeExpiredDiscards } from "./trash";
export const storageKey = "ongi.prototype.v1";
export interface StorageAdapter {
  getItem(key: string): string | null;
  flush?(): Promise<void>;
  reload?(): Promise<void>;
  setItem(key: string, value: string): void;
}
/** Replace this interface's implementation when a verified dashboard API exists. */
export interface PrototypeRepository {
  getSnapshot(): DemoState;
  getStorageError(): string;
  subscribe(listener: () => void): () => void;
  execute(command: Command): Promise<void>;
  refresh(): Promise<void>;
  storageWarning: string;
}
type ReadResult =
  | { kind: "missing"; raw: null }
  | { kind: "ready"; raw: string; state: DemoState; purged: boolean }
  | { kind: "error"; message: string };
const readError =
  "저장된 시연 데이터를 읽지 못했습니다. 기존 저장값은 변경하지 않았습니다. 저장소 접근이나 데이터 복구 후 다시 읽거나, 직접 초기화를 선택해 주세요. 변경·저장과 가상 분석을 중단했습니다.";
const missingError =
  "사용 중이던 시연 저장값이 없습니다. 이전 화면의 데이터로 다시 저장하지 않습니다. 다른 탭의 정상 데이터를 다시 읽거나 직접 초기화를 선택해 주세요.";
const writeError =
  "브라우저 저장 공간이 부족하거나 저장이 차단됐습니다. 처리 결과는 반영하지 않았습니다. 저장 공간·권한을 확인하고 다시 읽어 주세요.";
export function createMockRepository(
  storage?: StorageAdapter,
): PrototypeRepository {
  // Explicitly storage-less callers retain the existing in-memory demo mode.
  // Browser access errors use a throwing adapter, never this fallback.
  let memory: string | null = null;
  const backing = storage ?? {
    getItem: () => memory,
    setItem: (_key: string, value: string) => {
      memory = value;
    },
  };
  const memoryWarning = storage
    ? ""
    : "브라우저 저장소를 사용할 수 없어 새로고침하면 시연 상태가 사라집니다.";
  let migrated: Extract<ReadResult, { kind: "ready" }> | undefined;
  const read = (): ReadResult => {
    try {
      const raw = backing.getItem(storageKey);
      if (raw === null) return { kind: "missing", raw };
      // Always read storage first; the cache must never hide access errors.
      // Reuse a successful migration while its raw value is unchanged, so a
      // read-only recovery cannot regenerate legacy job IDs before first save.
      if (migrated?.raw === raw) {
        const state = purgeExpiredDiscards(migrated.state, Date.now());
        return {
          ...migrated,
          state,
          purged: migrated.purged || state !== migrated.state,
        };
      }
      const legacy = migrateDemoState(JSON.parse(raw));
      const state = purgeExpiredDiscards(legacy, Date.now());
      migrated = {
        kind: "ready",
        raw,
        state,
        purged: state !== legacy,
      };
      return migrated;
    } catch {
      return { kind: "error", message: readError };
    }
  };
  const first = read();
  let error = first.kind === "error" ? first.message : "";
  // A failed read has no trustworthy snapshot. This empty placeholder is never
  // written, and the Provider displays recovery instead of business screens.
  let state: DemoState =
    first.kind === "ready"
      ? first.state
      : first.kind === "missing"
        ? initialState()
        : {
            version: 3,
            now: new Date().toISOString(),
            folders: [],
            letters: [],
            replies: [],
            meetings: [],
            imports: [],
            inbox: { folderIds: [], replyVersions: {} },
          };
  if (first.kind !== "error") {
    try {
      const serialized = JSON.stringify(state);
      if (serialized !== first.raw) {
        // Never overwrite a value changed by another tab during initialization.
        if (backing.getItem(storageKey) !== first.raw) error = readError;
        else backing.setItem(storageKey, serialized);
      }
    } catch {
      error = writeError;
    }
  }
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((fn) => fn());
  const block = (message: string) => {
    if (error !== message) {
      error = message;
      emit();
    }
    return new Error(message);
  };
  const accept = (next: DemoState) => {
    const changed = !!error || JSON.stringify(next) !== JSON.stringify(state);
    error = "";
    if (changed) {
      state = next;
      emit();
    }
  };
  const refreshCached = () => {
    const result = read();
    if (result.kind === "error") throw block(result.message);
    if (result.kind === "missing") throw block(missingError);
    const serialized = JSON.stringify(result.state);
    if (result.purged && serialized !== result.raw) {
      try {
        if (backing.getItem(storageKey) !== result.raw)
          throw new Error("changed");
        backing.setItem(storageKey, serialized);
      } catch {
        throw block(writeError);
      }
    }
    if (backing.flush) return backing.flush().then(() => accept(result.state));
    accept(result.state);
  };
  const refresh = () => {
    if (backing.reload || backing.flush)
      return (async () => {
        await backing.flush?.();
        await backing.reload?.();
        await refreshCached();
      })();
    return refreshCached();
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === storageKey || e.key === null) {
      try {
        const task = refresh();
        if (task)
          void task.catch(() => {
            block(readError);
          });
      } catch {
        /* Synchronous adapters publish their recovery error in refreshCached. */
      }
    }
  };
  let queue = Promise.resolve();
  const enqueue = (work: () => void | Promise<void>) => {
    const task = queue.then(work);
    queue = task.catch(() => {});
    return task;
  };
  return {
    getSnapshot: () => state,
    getStorageError: () => error,
    subscribe: (fn) => {
      if (!listeners.size && typeof window !== "undefined")
        window.addEventListener("storage", onStorage);
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
        if (!listeners.size && typeof window !== "undefined")
          window.removeEventListener("storage", onStorage);
      };
    },
    get storageWarning() {
      return error || memoryWarning;
    },
    execute(command) {
      const commit = async () => {
        if (command.type !== "reset") {
          try {
            await backing.flush?.();
            await backing.reload?.();
          } catch {
            throw block(readError);
          }
        }
        // Only a user's explicit reset may replace unreadable saved data.
        if (error && command.type !== "reset") throw new Error(error);
        let previous = state;
        if (command.type !== "reset") {
          const result = read();
          if (result.kind === "error") throw block(result.message);
          if (result.kind === "missing") throw block(missingError);
          previous = result.state;
        }
        const next = applyCommand(previous, command);
        if (next !== previous) {
          try {
            backing.setItem(storageKey, JSON.stringify(next));
          } catch {
            throw block(writeError);
          }
        }
        try {
          await backing.flush?.();
        } catch {
          throw block(writeError);
        }
        accept(next);
      };
      return enqueue(async () => {
        if (typeof window !== "undefined" && navigator.locks)
          await navigator.locks.request(storageKey, commit);
        else await commit();
      });
    },
    refresh: () => enqueue(refresh),
  };
}
