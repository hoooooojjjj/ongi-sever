/**
 * Encrypted local draft persistence for postman unsent reply photos.
 * Mirrors volunteer/draftStorage.ts: uses IndexedDB + Web Crypto API
 * (AES-GCM 256-bit, non-extractable key) so unsent reply photos survive
 * network failures and app/tab restarts without storing plaintext in localStorage,
 * and are deleted immediately upon successful submission.
 */

import type { Page } from "../prototype/model";

export type EncryptedReplyDraftMap = Record<string, Page[]>;

const DB_NAME = "ongi-postman-draft-v1";
const DB_VERSION = 1;
const KEY_STORE = "keys";
const DATA_STORE = "drafts";
const KEY_ID = "reply-draft-aes-gcm-key";
const RECORD_ID = "unsent-reply-drafts";

interface StoredCipherRecord {
  iv: Uint8Array;
  ciphertext: ArrayBuffer;
  updatedAt: number;
}

function isSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof indexedDB !== "undefined" &&
    typeof crypto !== "undefined" &&
    typeof crypto.subtle !== "undefined"
  );
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(KEY_STORE)) {
        db.createObjectStore(KEY_STORE);
      }
      if (!db.objectStoreNames.contains(DATA_STORE)) {
        db.createObjectStore(DATA_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
}

function txGet<T>(
  db: IDBDatabase,
  storeName: string,
  key: IDBValidKey,
): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function txPut(
  db: IDBDatabase,
  storeName: string,
  key: IDBValidKey,
  value: unknown,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function txDelete(
  db: IDBDatabase,
  storeName: string,
  key: IDBValidKey,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getOrCreateKey(db: IDBDatabase): Promise<CryptoKey> {
  const existing = await txGet<CryptoKey>(db, KEY_STORE, KEY_ID);
  if (existing) return existing;

  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false, // non-extractable
    ["encrypt", "decrypt"],
  );
  await txPut(db, KEY_STORE, KEY_ID, key);
  return key;
}

function pruneEmptyDrafts(
  drafts: EncryptedReplyDraftMap,
): EncryptedReplyDraftMap {
  const cleaned: EncryptedReplyDraftMap = {};
  for (const [key, pages] of Object.entries(drafts)) {
    if (Array.isArray(pages) && pages.length > 0) {
      cleaned[key] = pages;
    }
  }
  return cleaned;
}

export async function saveEncryptedReplyDrafts(
  drafts: EncryptedReplyDraftMap,
): Promise<void> {
  if (!isSupported()) return;
  const cleaned = pruneEmptyDrafts(drafts);
  if (Object.keys(cleaned).length === 0) {
    await clearEncryptedReplyDrafts();
    return;
  }
  try {
    const db = await openDb();
    try {
      const key = await getOrCreateKey(db);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const encoded = new TextEncoder().encode(JSON.stringify(cleaned));
      const ciphertext = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        key,
        encoded,
      );
      const record: StoredCipherRecord = {
        iv,
        ciphertext,
        updatedAt: Date.now(),
      };
      await txPut(db, DATA_STORE, RECORD_ID, record);
    } finally {
      db.close();
    }
  } catch {
    /* Fail softly if storage quota or private-browsing IndexedDB is restricted. */
  }
}

export async function loadEncryptedReplyDrafts(): Promise<EncryptedReplyDraftMap | null> {
  if (!isSupported()) return null;
  try {
    const db = await openDb();
    try {
      const key = await txGet<CryptoKey>(db, KEY_STORE, KEY_ID);
      const record = await txGet<StoredCipherRecord>(db, DATA_STORE, RECORD_ID);
      if (!key || !record) return null;

      const plaintext = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: record.iv as BufferSource },
        key,
        record.ciphertext,
      );
      const parsed = JSON.parse(
        new TextDecoder().decode(plaintext),
      ) as EncryptedReplyDraftMap;

      if (!parsed || typeof parsed !== "object") {
        return null;
      }
      const cleaned = pruneEmptyDrafts(parsed);
      return Object.keys(cleaned).length > 0 ? cleaned : null;
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function clearEncryptedReplyDrafts(): Promise<void> {
  if (!isSupported()) return;
  try {
    const db = await openDb();
    try {
      await txDelete(db, DATA_STORE, RECORD_ID);
    } finally {
      db.close();
    }
  } catch {
    /* Ignore cleanup errors in restricted environments. */
  }
}
