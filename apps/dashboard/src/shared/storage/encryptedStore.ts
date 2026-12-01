export interface EncryptedStore<T> {
  read(): Promise<T | null>;
  write(value: T | null): Promise<boolean>;
}
export function supportsEncryptedStorage() {
  return (
    typeof indexedDB !== "undefined" &&
    typeof crypto !== "undefined" &&
    !!crypto.subtle
  );
}

/** Serialize read/modify/delete, including cross-tab calls when Web Locks is available. */
export function createEncryptedStore<T>(
  dbName: string,
  keyId: string,
  recordId: string,
): EncryptedStore<T> {
  let queue = Promise.resolve();
  function serial<R>(work: () => Promise<R>): Promise<R> {
    const task = queue.then(async () => {
      if (typeof navigator !== "undefined" && navigator.locks)
        return await navigator.locks.request(
          `ongi.encrypted.${dbName}`,
          async () => await work(),
        );
      return await work();
    });
    queue = task.then(
      () => {},
      () => {},
    );
    return task;
  }
  async function open() {
    return new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(dbName, 1);
      request.onupgradeneeded = () => {
        for (const name of ["keys", "drafts"])
          if (!request.result.objectStoreNames.contains(name))
            request.result.createObjectStore(name);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(new Error("암호화 저장소를 열지 못했습니다."));
      request.onblocked = () =>
        reject(new Error("다른 탭을 닫은 뒤 저장소를 다시 열어 주세요."));
    });
  }
  function get<R>(
    db: IDBDatabase,
    store: string,
    id: string,
  ): Promise<R | undefined> {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, "readonly");
      const req = tx.objectStore(store).get(id);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(new Error("암호화 자료를 읽지 못했습니다."));
      tx.onabort = () => reject(new Error("암호화 자료 읽기가 취소됐습니다."));
    });
  }
  async function getKey(db: IDBDatabase) {
    const existing = await get<CryptoKey>(db, "keys", keyId);
    if (existing) return existing;
    const generated = await crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
    // Re-check in one transaction so two first-use tabs cannot replace each other's key.
    return new Promise<CryptoKey>((resolve, reject) => {
      const tx = db.transaction("keys", "readwrite"),
        store = tx.objectStore("keys"),
        req = store.get(keyId);
      let selected: CryptoKey;
      req.onsuccess = () => {
        selected = req.result ?? generated;
        if (!req.result) store.put(selected, keyId);
      };
      tx.oncomplete = () => resolve(selected);
      tx.onerror = tx.onabort = () =>
        reject(new Error("암호화 키를 보관하지 못했습니다."));
    });
  }
  async function useDb<R>(work: (db: IDBDatabase) => Promise<R>) {
    const db = await open();
    try {
      return await work(db);
    } finally {
      db.close();
    }
  }
  return {
    read: () =>
      serial(async () => {
        if (!supportsEncryptedStorage()) return null;
        return useDb(async (db) => {
          const record = await get<{ iv: Uint8Array; ciphertext: ArrayBuffer }>(
            db,
            "drafts",
            recordId,
          );
          if (!record) return null;
          const key = await get<CryptoKey>(db, "keys", keyId);
          if (!key)
            throw new Error(
              "암호화 키를 찾지 못했습니다. 기존 자료는 변경하지 않았습니다.",
            );
          try {
            const bytes = await crypto.subtle.decrypt(
              { name: "AES-GCM", iv: record.iv as BufferSource },
              key,
              record.ciphertext,
            );
            return JSON.parse(new TextDecoder().decode(bytes)) as T;
          } catch {
            throw new Error(
              "암호화 자료를 복원하지 못했습니다. 기존 자료는 변경하지 않았습니다.",
            );
          }
        });
      }),
    write: (value) => {
      const snapshot = value === null ? null : JSON.stringify(value);
      return serial(async () => {
        if (!supportsEncryptedStorage()) return false;
        return useDb(async (db) => {
          let record: unknown;
          if (snapshot !== null) {
            const key = await getKey(db),
              iv = crypto.getRandomValues(new Uint8Array(12));
            const ciphertext = await crypto.subtle.encrypt(
              { name: "AES-GCM", iv },
              key,
              new TextEncoder().encode(snapshot),
            );
            record = { iv, ciphertext, updatedAt: Date.now() };
          }
          await new Promise<void>((resolve, reject) => {
            const tx = db.transaction("drafts", "readwrite"),
              store = tx.objectStore("drafts");
            if (snapshot === null) store.delete(recordId);
            else store.put(record, recordId);
            tx.oncomplete = () => resolve();
            tx.onerror = tx.onabort = () =>
              reject(
                new Error(
                  "암호화 저장에 실패했습니다. 현재 사진은 화면에 유지됩니다.",
                ),
              );
          });
          return true;
        });
      });
    },
  };
}
