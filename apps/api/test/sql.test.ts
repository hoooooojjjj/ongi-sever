import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { database, PgRepo, seed, MemoryStorage } from "./support";
import { MockOcrProvider } from "../src/modules/ai/ocr/providers/mock.provider";
import { cleanup } from "../src/modules/ai/supabase";

test("actual migration: atomic acquisition, lease fencing, retry preservation, RLS and RPC privileges", async () => {
  const db = await database();
  try {
    const repo = new PgRepo(db);
    const { id, records } = await seed(repo, 2);
    const [a, b] = await Promise.all([repo.claim(), repo.claim()]);
    assert.equal([a, b].filter(Boolean).length, 1);
    const first = (a ?? b)!;
    await db.query(
      "update ocr_jobs set lease_until=now()-interval '1 second' where id=$1",
      [id],
    );
    const second = (await repo.claim())!;
    assert.notEqual(first.lease_token, second.lease_token);
    const result = await new MockOcrProvider().recognize(
      Buffer.alloc(0),
      records[0].id,
    );
    assert.equal(
      await repo.save(first, (await repo.pages(id))[0], result, null, false),
      false,
    );
    assert.equal(await repo.renew(first), false);
    assert.equal(await repo.finish(first), false);
    assert.equal(
      await repo.save(second, (await repo.pages(id))[0], result, null, false),
      true,
    );
    assert.equal(
      await repo.save(
        second,
        (await repo.pages(id))[1],
        null,
        "PROVIDER_TIMEOUT",
        true,
      ),
      true,
    );
    await repo.finish(second);
    assert.equal((await repo.get(id))!.status, "queued");
    await db.query("update ocr_jobs set available_at=now() where id=$1", [id]);
    const last = (await repo.claim())!;
    assert.equal((await repo.pages(id))[0].status, "completed");
    await repo.save(
      last,
      (await repo.pages(id))[1],
      null,
      "PROVIDER_TIMEOUT",
      true,
    );
    await repo.finish(last);
    assert.equal((await repo.get(id))!.status, "partial_failed");
    assert.equal((await repo.pages(id))[1].error_code, "PROVIDER_TIMEOUT");
    const rights = await db.query<any>(
      "select has_table_privilege('anon','ocr_jobs','select') as table_ok,has_function_privilege('authenticated','ocr_claim(integer,integer,text)','execute') as rpc_ok",
    );
    assert.equal(rights.rows[0].table_ok, false);
    assert.equal(rights.rows[0].rpc_ok, false);
  } finally {
    await db.close();
  }
});
test("disk persistence across restart and exhausted lease recovery", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ongi-db-"));
  let db = await database(dir);
  let id = "";
  try {
    const repo = new PgRepo(db);
    id = (await seed(repo)).id;
    await repo.claim();
    await db.query(
      "update ocr_jobs set attempts=3,lease_until=now()-interval '1 second' where id=$1",
      [id],
    );
    await db.close();
    db = new PGlite(dir);
    const restarted = new PgRepo(db);
    assert.equal(await restarted.claim(), null);
    assert.equal((await restarted.get(id))!.status, "failed");
    assert.equal(
      (await restarted.pages(id))[0].error_code,
      "WORKER_LEASE_EXHAUSTED",
    );
  } finally {
    await db.close();
    await rm(dir, { recursive: true, force: true });
  }
});
test("persistent upload manifest cleanup retries storage failures before deleting DB rows", async () => {
  const db = await database();
  try {
    const repo = new PgRepo(db);
    const storage = new MemoryStorage();
    const { id, records } = await seed(repo);
    for (const p of records) {
      storage.files.set(p.original_path, Buffer.alloc(1));
      storage.files.set(p.processed_path, Buffer.alloc(1));
    }
    await db.query(
      "update ocr_jobs set expires_at=now()-interval '1 second' where id=$1",
      [id],
    );
    storage.fail = true;
    assert.deepEqual(await cleanup(repo, storage), {
      removedJobs: 0,
      failedJobs: 1,
    });
    assert.equal(await repo.get(id), null);
    assert.equal(await repo.claim(), null);
    storage.fail = false;
    assert.deepEqual(await cleanup(repo, storage), {
      removedJobs: 1,
      failedJobs: 0,
    });
    assert.equal(storage.files.size, 0);
    assert.equal((await db.query("select * from ocr_jobs")).rows.length, 0);
  } finally {
    await db.close();
  }
});

test("crash after last page save but before finish recovers as completed at attempt limit", async () => {
  const db = await database();
  try {
    const repo = new PgRepo(db);
    const { id } = await seed(repo);
    await db.query("update ocr_jobs set attempts=2 where id=$1", [id]);
    const job = (await repo.claim())!;
    const page = (await repo.pages(id))[0];
    await repo.save(
      job,
      page,
      await new MockOcrProvider().recognize(Buffer.alloc(0), page.id),
      null,
      false,
    );
    await db.query(
      "update ocr_jobs set lease_until=now()-interval '1 second' where id=$1",
      [id],
    );
    assert.equal(await repo.claim(), null);
    assert.equal((await repo.get(id))!.status, "completed");
  } finally {
    await db.close();
  }
});
