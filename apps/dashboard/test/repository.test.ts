import { test } from "node:test";
import assert from "node:assert/strict";
import { initialState } from "../src/features/prototype/fixtures";
import {
  createMockRepository,
  storageKey,
} from "../src/features/prototype/repository";

function memory(raw: string | null = null) {
  const values = new Map<string, string>();
  if (raw !== null) values.set(storageKey, raw);
  let readsFail = false;
  let writesFail = false;
  let writes = 0;
  return {
    values,
    get writes() {
      return writes;
    },
    failReads(value = true) {
      readsFail = value;
    },
    failWrites(value = true) {
      writesFail = value;
    },
    getItem(key: string) {
      if (readsFail) throw new Error("synthetic access failure");
      return values.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (writesFail) throw new Error("synthetic quota failure");
      writes++;
      values.set(key, value);
    },
  };
}

test("first use seeds only an absent key; reload preserves every entity and processing job", () => {
  const storage = memory();
  const first = createMockRepository(storage);
  assert.equal(first.getStorageError(), "");
  assert.equal(storage.writes, 1);
  assert.ok(first.getSnapshot().letters.length);
  const raw = storage.values.get(storageKey)!;
  const second = createMockRepository(storage);
  assert.deepEqual(second.getSnapshot(), first.getSnapshot());
  assert.equal(storage.values.get(storageKey), raw);
  assert.equal(storage.writes, 1);
});

test("normal data is read without rewriting folders, pages, replies, versions or histories", () => {
  const saved = initialState();
  saved.replies[0].previousVersions = [structuredClone(saved.replies[1])];
  const raw = JSON.stringify(saved);
  const storage = memory(raw);
  assert.deepEqual(createMockRepository(storage).getSnapshot(), saved);
  assert.equal(storage.values.get(storageKey), raw);
  assert.equal(storage.writes, 0);
});

for (const [name, raw] of [
  ["invalid JSON", "{broken-json"],
  ["empty saved string", ""],
  [
    "unsupported migration version",
    JSON.stringify({ ...initialState(), version: 999 }),
  ],
  [
    "malformed nested migration input",
    JSON.stringify({ ...initialState(), letters: [{}] }),
  ],
] as const) {
  test(`${name} blocks all writes and refresh without replacing the original value`, async () => {
    const storage = memory(raw);
    const repo = createMockRepository(storage);
    assert.ok(repo.getStorageError());
    assert.equal(repo.getSnapshot().letters.length, 0);
    await assert.rejects(repo.execute({ type: "advanceTime", days: 1 }));
    await assert.rejects(repo.execute({ type: "importLetters" }));
    await assert.rejects(repo.refresh());
    assert.equal(storage.values.get(storageKey), raw);
    assert.equal(storage.writes, 0);
    assert.ok(createMockRepository(storage).getStorageError());
    assert.equal(storage.writes, 0);
  });
}

test("storage access failure never seeds data or enables an editable memory fallback", async () => {
  const raw = JSON.stringify(initialState());
  const storage = memory(raw);
  storage.failReads();
  const repo = createMockRepository(storage);
  assert.ok(repo.getStorageError());
  await assert.rejects(repo.execute({ type: "advanceTime", days: 1 }));
  assert.equal(storage.values.get(storageKey), raw);
  assert.equal(storage.writes, 0);
  storage.failReads(false);
  // Recovery must read the trustworthy saved state before allowing commands.
  await assert.rejects(repo.execute({ type: "advanceTime", days: 1 }));
  await repo.refresh();
  assert.equal(repo.getStorageError(), "");
  assert.deepEqual(repo.getSnapshot(), JSON.parse(raw));
  assert.equal(storage.writes, 0);
});

test("a failure discovered by a command preserves the last snapshot and notifies subscribers", async () => {
  const storage = memory(JSON.stringify(initialState()));
  const repo = createMockRepository(storage);
  const before = repo.getSnapshot();
  let events = 0;
  const stop = repo.subscribe(() => events++);
  const broken = "{synthetic-corruption";
  storage.values.set(storageKey, broken);
  const results = await Promise.allSettled([
    repo.execute({ type: "advanceTime", days: 1 }),
    repo.execute({ type: "importLetters" }),
  ]);
  assert.ok(results.every((r) => r.status === "rejected"));
  assert.equal(repo.getSnapshot(), before);
  assert.equal(storage.values.get(storageKey), broken);
  assert.equal(storage.writes, 0);
  assert.equal(events, 1);
  stop();
});

test("refresh failure also blocks later commands; recovery reads without writing", async () => {
  const raw = JSON.stringify(initialState());
  const storage = memory(raw);
  const repo = createMockRepository(storage);
  storage.failReads();
  await assert.rejects(repo.refresh());
  storage.failReads(false);
  await assert.rejects(repo.execute({ type: "importLetters" }));
  await repo.refresh();
  assert.equal(repo.getStorageError(), "");
  assert.equal(storage.values.get(storageKey), raw);
  assert.equal(storage.writes, 0);
});

test("a key removed after startup never resurrects the old snapshot", async () => {
  const storage = memory(JSON.stringify(initialState()));
  const repo = createMockRepository(storage);
  storage.values.delete(storageKey);
  await assert.rejects(repo.execute({ type: "advanceTime", days: 1 }));
  await assert.rejects(repo.refresh());
  assert.equal(storage.values.has(storageKey), false);
  assert.equal(storage.writes, 0);
});

test("recovering a legacy value keeps migrated job IDs stable until the first successful save", async () => {
  const storage = memory("{broken-json");
  const repo = createMockRepository(storage);
  const legacy = JSON.parse(JSON.stringify(initialState()));
  legacy.version = 2;
  for (const l of legacy.letters) delete l.processing;
  for (const r of legacy.replies) delete r.processing;
  const raw = JSON.stringify(legacy);
  storage.values.set(storageKey, raw);
  await repo.refresh();
  assert.equal(storage.values.get(storageKey), raw);
  assert.equal(storage.writes, 0);
  const reply = repo
    .getSnapshot()
    .replies.find((r) => r.recommendation === "analyzing")!;
  const job = reply.processing;
  await repo.execute({
    type: "processingTick",
    target: "reply",
    id: reply.id,
    jobId: job.id,
    inputVersion: reply.version,
    at: job.ocrStartedAt,
  });
  const saved = repo.getSnapshot().replies.find((r) => r.id === reply.id)!;
  assert.equal(saved.processing.id, job.id);
  assert.equal(saved.processing.ocrStatus, "processing");
  assert.equal(storage.writes, 1);
  assert.deepEqual(
    createMockRepository(storage).getSnapshot(),
    repo.getSnapshot(),
  );
});

test("only explicit reset replaces corrupt data, and it leaves other stored drafts intact", async () => {
  const storage = memory("{broken-json");
  storage.values.set("ongi.prototype.reply-drafts", "synthetic draft");
  const repo = createMockRepository(storage);
  storage.failWrites();
  await assert.rejects(repo.execute({ type: "reset" }));
  assert.equal(storage.values.get(storageKey), "{broken-json");
  assert.ok(repo.getStorageError());
  storage.failWrites(false);
  await repo.execute({ type: "reset" });
  assert.equal(repo.getStorageError(), "");
  assert.equal(storage.writes, 1);
  assert.ok(repo.getSnapshot().letters.length);
  assert.equal(
    storage.values.get("ongi.prototype.reply-drafts"),
    "synthetic draft",
  );
  assert.deepEqual(
    createMockRepository(storage).getSnapshot(),
    repo.getSnapshot(),
  );
});

test("quota errors leave both saved data and last snapshot intact until a successful reread", async () => {
  const raw = JSON.stringify(initialState());
  const storage = memory(raw);
  const repo = createMockRepository(storage);
  const before = repo.getSnapshot();
  storage.failWrites();
  await assert.rejects(repo.execute({ type: "advanceTime", days: 1 }));
  assert.equal(repo.getSnapshot(), before);
  assert.equal(storage.values.get(storageKey), raw);
  storage.failWrites(false);
  await assert.rejects(repo.execute({ type: "advanceTime", days: 1 }));
  await repo.refresh();
  await repo.execute({ type: "advanceTime", days: 1 });
  const expected = structuredClone(before);
  expected.now = new Date(Date.parse(before.now) + 86400000).toISOString();
  assert.deepEqual(repo.getSnapshot(), expected);
  assert.deepEqual(createMockRepository(storage).getSnapshot(), expected);
});

test("a value changed during startup is not overwritten by seed data", () => {
  const raw = JSON.stringify(initialState());
  const storage = memory(raw);
  let first = true;
  const repo = createMockRepository({
    getItem: (key) => {
      if (first) {
        first = false;
        return null;
      }
      return storage.getItem(key);
    },
    setItem: storage.setItem,
  });
  assert.ok(repo.getStorageError());
  assert.equal(storage.values.get(storageKey), raw);
  assert.equal(storage.writes, 0);
});

test("storage events preserve cross-tab updates and recover from invalid values without writes", async (t) => {
  const events = new EventTarget();
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      addEventListener: events.addEventListener.bind(events),
      removeEventListener: events.removeEventListener.bind(events),
    },
  });
  t.after(() => {
    if (previousWindow)
      Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  });
  const storage = memory(JSON.stringify(initialState()));
  const repo = createMockRepository(storage);
  let notifications = 0;
  const stop = repo.subscribe(() => notifications++);
  const dispatch = (key: string | null = storageKey) =>
    events.dispatchEvent(Object.assign(new Event("storage"), { key }));
  storage.values.set(storageKey, "broken");
  dispatch("unrelated-key");
  assert.equal(repo.getStorageError(), "");
  dispatch();
  assert.ok(repo.getStorageError());
  const restored = initialState();
  restored.folders[0].volunteer = "synthetic recovery";
  storage.values.set(storageKey, JSON.stringify(restored));
  dispatch();
  assert.equal(repo.getStorageError(), "");
  assert.deepEqual(repo.getSnapshot(), restored);
  const other = createMockRepository(storage);
  await other.execute({ type: "advanceTime", days: 1 });
  dispatch();
  assert.deepEqual(repo.getSnapshot(), other.getSnapshot());
  assert.equal(storage.writes, 1);
  storage.values.delete(storageKey);
  dispatch(null);
  assert.ok(repo.getStorageError());
  assert.equal(storage.values.has(storageKey), false);
  assert.equal(notifications, 4);
  stop();
});
