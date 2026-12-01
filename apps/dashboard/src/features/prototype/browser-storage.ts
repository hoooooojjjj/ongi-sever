import {
  createEncryptedStore,
  supportsEncryptedStorage,
} from "../../shared/storage/encryptedStore";
import { createId } from "../../shared/id";
import { storageKey, type StorageAdapter } from "./repository";

/** Synchronous cache for snapshots, durable async commit before a command is accepted. */
export async function createEncryptedBrowserStorage(): Promise<
  StorageAdapter | undefined
> {
  const encrypted = createEncryptedStore<string>(
    "ongi-prototype-state-v1",
    "prototype-aes-gcm-key",
    "workflow-state",
  );
  const marker = (raw: string | null) => {
    try {
      return raw !== null && JSON.parse(raw).encrypted === true;
    } catch {
      return false;
    }
  };
  const legacy = localStorage.getItem(storageKey);
  if (!supportsEncryptedStorage()) {
    if (legacy && !marker(legacy))
      throw new Error(
        "이전 업무 자료를 안전하게 복원하려면 HTTPS로 접속해 주세요. 기존 자료는 유지됩니다.",
      );
    if (legacy)
      throw new Error("암호화된 업무 자료는 HTTPS에서 복원할 수 있습니다.");
    return undefined;
  }
  let cache = await encrypted.read();
  if (legacy && !marker(legacy)) {
    JSON.parse(legacy); // Never overwrite malformed legacy state.
    if (cache && cache !== legacy)
      throw new Error(
        "서로 다른 이전 업무 자료를 자동으로 덮어쓰지 않았습니다.",
      );
    if (!(await encrypted.write(legacy)) || (await encrypted.read()) !== legacy)
      throw new Error("이전 업무 자료의 암호화 보관을 확인하지 못했습니다.");
    if (localStorage.getItem(storageKey) !== legacy)
      throw new Error(
        "다른 탭에서 업무 자료가 바뀌었습니다. 다시 열어 주세요.",
      );
    cache = legacy;
    localStorage.setItem(
      storageKey,
      JSON.stringify({ encrypted: true, revision: createId() }),
    );
  }
  if (legacy && marker(legacy) && cache === null)
    throw new Error(
      "암호화된 업무 자료가 없습니다. 기존 상태를 덮어쓰지 않았습니다.",
    );
  let pending = Promise.resolve();
  return {
    getItem: () => cache,
    setItem: (_key, value) => {
      pending = encrypted.write(value).then((persisted) => {
        if (!persisted) throw new Error("암호화 저장을 완료하지 못했습니다.");
        cache = value;
        // Only a revision is public. Existing cross-tab storage events remain usable.
        localStorage.setItem(
          storageKey,
          JSON.stringify({ encrypted: true, revision: createId() }),
        );
      });
      void pending.catch(() => {});
    },
    flush: () => pending,
    reload: async () => {
      await pending;
      const raw = localStorage.getItem(storageKey);
      if (raw && !marker(raw))
        throw new Error(
          "이전 버전 탭에서 업무 자료를 변경했습니다. 해당 탭을 닫고 다시 열어 주세요.",
        );
      cache = await encrypted.read();
    },
  };
}

/** Only called by the existing explicitly confirmed demo-reset UI. Draft DBs are untouched. */
export async function resetEncryptedBrowserState(serialized: string) {
  const encrypted = createEncryptedStore<string>(
    "ongi-prototype-state-v1",
    "prototype-aes-gcm-key",
    "workflow-state",
  );
  if (
    !(await encrypted.write(serialized)) ||
    (await encrypted.read()) !== serialized
  )
    throw new Error("암호화 저장소를 초기화하지 못했습니다.");
  localStorage.setItem(
    storageKey,
    JSON.stringify({ encrypted: true, revision: createId() }),
  );
}
