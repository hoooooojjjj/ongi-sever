import { ConflictException, ServiceUnavailableException } from "@nestjs/common";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { discardExpiryAt } from "./retention";
export const tables = [
  "assets",
  "folders",
  "letters",
  "claims",
  "replies",
  "documents",
  "reply_versions",
  "runs",
  "run_attempts",
  "events",
  "meetings",
  "receipts",
  "requests",
] as const;
export type Table = (typeof tables)[number];
export interface Row {
  id: string;
  revision: number;
  data: any;
}
export type Rows = Record<Table, Row[]>;
export const emptyRows = (): Rows =>
  Object.fromEntries(tables.map((t) => [t, []])) as unknown as Rows;
export interface Store {
  ready?(): Promise<void>;
  hasPendingWork?(): Promise<boolean>;
  load(): Promise<Rows>;
  commit(reads: unknown[], writes: unknown[]): Promise<void>;
  expiredDiscards?(): Promise<{ id: string; paths: string[] }[]>;
  purgeExpiredDiscard?(id: string): Promise<boolean>;
}
/** Request-local unit of work. Reads are validated with writes in one DB transaction. */
export class UnitOfWork {
  readonly reads = new Map<
    string,
    { table: Table; id: string; revision: number }
  >();
  readonly writes = new Map<string, { table: Table; id: string; data: any }>();
  constructor(readonly rows: Rows) {}
  get<T = any>(table: Table, id: string): T | undefined {
    const key = table + ":" + id;
    const row = this.rows[table].find((r) => r.id === id);
    this.reads.set(key, { table, id, revision: row?.revision ?? 0 });
    return this.writes.get(key)?.data ?? structuredClone(row?.data);
  }
  list<T = any>(table: Table, filter: (data: T) => boolean = () => true): T[] {
    const ids = new Set([
      ...this.rows[table].map((r) => r.id),
      ...Array.from(this.writes.values())
        .filter((w) => w.table === table)
        .map((w) => w.id),
    ]);
    return Array.from(ids)
      .filter((id) => {
        const v =
          this.writes.get(table + ":" + id)?.data ??
          this.rows[table].find((r) => r.id === id)?.data;
        return v && filter(v);
      })
      .map((id) => this.get<T>(table, id)!);
  }
  put(table: Table, data: any) {
    if (!this.reads.has(table + ":" + data.id)) this.get(table, data.id);
    this.writes.set(table + ":" + data.id, {
      table,
      id: data.id,
      data: structuredClone(data),
    });
  }
}
export class SupabaseMvpStore implements Store {
  readonly db: SupabaseClient;
  constructor(url: string, key: string) {
    this.db = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (i, o) =>
          fetch(i, {
            ...o,
            signal: AbortSignal.timeout(30000),
            redirect: "error",
          }),
      },
    });
  }
  async ready() {
    const { data, error } = await this.db.rpc("service_deployment_ready");
    if (error || data !== true)
      throw new ServiceUnavailableException("MVP_SCHEMA_NOT_READY");
    const { error: retentionError } = await this.db.rpc(
      "service_expired_discard_candidates",
    );
    if (retentionError)
      throw new ServiceUnavailableException("MVP_SCHEMA_NOT_READY");
  }
  async expiredDiscards(): Promise<{ id: string; paths: string[] }[]> {
    const { data, error } = await this.db.rpc(
      "service_expired_discard_candidates",
    );
    if (error)
      throw new ServiceUnavailableException("MVP_DATABASE_UNAVAILABLE");
    return data ?? [];
  }
  async purgeExpiredDiscard(id: string): Promise<boolean> {
    const { data, error } = await this.db.rpc("service_purge_expired_discard", {
      p_id: id,
    });
    if (error)
      throw new ServiceUnavailableException("MVP_DATABASE_UNAVAILABLE");
    return data === true;
  }
  async hasPendingWork(): Promise<boolean> {
    const { data, error } = await this.db
      .from("service_runs")
      .select("id")
      .in("status", ["queued", "running"])
      .limit(1);
    if (error)
      throw new ServiceUnavailableException("MVP_DATABASE_UNAVAILABLE");
    return (data?.length ?? 0) > 0;
  }
  async load(): Promise<Rows> {
    const { data, error } = await this.db.rpc("service_snapshot");
    if (error)
      throw new ServiceUnavailableException("MVP_DATABASE_UNAVAILABLE");
    return data;
  }
  async commit(reads: unknown[], writes: unknown[]) {
    const { error } = await this.db.rpc("service_commit", {
      p_reads: reads,
      p_writes: writes,
    });
    if (error) {
      if (["40001", "23505"].includes(error.code))
        throw new ConflictException("MVP_VERSION_CONFLICT");
      throw new ServiceUnavailableException("MVP_DATABASE_UNAVAILABLE");
    }
  }
}
/** Test implementation, never used as a runtime fallback. */
export class MemoryMvpStore implements Store {
  rows = emptyRows();
  async expiredDiscards() {
    return this.rows.letters
      .filter(
        (row) =>
          row.data.status === "discarded" &&
          row.data.decision === "discard" &&
          row.data.discardedAt &&
          Number.isFinite(Date.parse(row.data.discardedAt)) &&
          Date.now() >= discardExpiryAt(row.data.discardedAt),
      )
      .filter(
        (row) =>
          !this.rows.replies.some((reply) => reply.data.letterId === row.id) &&
          !this.rows.claims.some((claim) => claim.data.letterId === row.id) &&
          !this.rows.meetings.some((meeting) =>
            meeting.data.letterIds?.includes(row.id),
          ) &&
          !this.rows.documents.some(
            (doc) =>
              doc.data.letterId === row.id &&
              this.rows.runs.some(
                (run) =>
                  run.data.documentId === doc.id &&
                  ["queued", "running"].includes(run.data.status),
              ),
          ),
      )
      .map((row) => ({
        id: row.id,
        paths: this.rows.assets
          .filter((asset) =>
            this.rows.documents.some(
              (doc) =>
                doc.data.letterId === row.id &&
                asset.data.documentId === doc.id,
            ),
          )
          .map((asset) => asset.data.path)
          .filter(Boolean),
      }));
  }
  async purgeExpiredDiscard(id: string) {
    if (!(await this.expiredDiscards()).some((item) => item.id === id))
      return false;
    const folderId = this.rows.letters.find((row) => row.id === id)?.data
      .folderId;
    const documentIds = new Set(
      this.rows.documents
        .filter((row) => row.data.letterId === id)
        .map((row) => row.id),
    );
    const runIds = new Set(
      this.rows.runs
        .filter((row) => documentIds.has(row.data.documentId))
        .map((row) => row.id),
    );
    this.rows.run_attempts = this.rows.run_attempts.filter(
      (row) => !runIds.has(row.data.runId),
    );
    this.rows.runs = this.rows.runs.filter((row) => !runIds.has(row.id));
    this.rows.assets = this.rows.assets.filter(
      (row) => !documentIds.has(row.data.documentId),
    );
    this.rows.documents = this.rows.documents.filter(
      (row) => !documentIds.has(row.id),
    );
    this.rows.events = this.rows.events.filter(
      (row) => row.data.entityId !== id,
    );
    this.rows.letters = this.rows.letters.filter((row) => row.id !== id);
    this.rows.folders = this.rows.folders.filter(
      (row) =>
        row.id !== folderId ||
        this.rows.letters.some((letter) => letter.data.folderId === row.id),
    );
    return true;
  }
  async hasPendingWork(): Promise<boolean> {
    return this.rows.runs.some((r) =>
      ["queued", "running"].includes(r.data.status),
    );
  }
  async load() {
    return structuredClone(this.rows);
  }
  async commit(reads: any[], writes: any[]) {
    for (const r of reads)
      if (
        (this.rows[r.table as Table].find((x) => x.id === r.id)?.revision ??
          0) !== r.revision
      )
        throw new ConflictException("MVP_VERSION_CONFLICT");
    const next = structuredClone(this.rows);
    for (const w of writes) {
      const list = next[w.table as Table],
        at = list.findIndex((x) => x.id === w.id);
      const row = {
        id: w.id,
        revision: at < 0 ? 1 : list[at].revision + 1,
        data: structuredClone(w.data),
      };
      if (at < 0) list.push(row);
      else list[at] = row;
    }
    const active = next.claims.filter((r) =>
      ["active", "submitted", "revision"].includes(r.data.status),
    );
    if (new Set(active.map((r) => r.data.letterId)).size !== active.length)
      throw new ConflictException("MVP_VERSION_CONFLICT");
    this.rows = next;
  }
}
