import "reflect-metadata";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { loadConfig } from "../src/platform/config";
import {
  Job,
  Page,
  Repository,
  Storage,
} from "../src/modules/ai/jobs/jobs.types";
import { OcrResult } from "../src/modules/ai/ocr/ocr.types";
import { ServiceError } from "../src/platform/common/service-error";
export const config = (more: Record<string, string> = {}) =>
  loadConfig({
    API_KEYS: JSON.stringify({
      alpha: "alpha-test-credential-000000000000000",
      beta: "beta-test-credential-0000000000000000",
    }),
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "synthetic-test-key",
    WORKER_ENABLED: "false",
    ANALYSIS_WORKER_ENABLED: "false",
    OCR_PROVIDER: "mock",
    ...more,
  });
export class PgRepo implements Repository {
  constructor(
    public db: PGlite,
    private c = config(),
  ) {}
  async rpc<T>(name: string, args: unknown[]): Promise<T> {
    const r = await this.db.query<any>(
      `select public.${name}(${args.map((_, i) => "$" + (i + 1)).join(",")}) as value`,
      args.map((v) =>
        v !== null && typeof v === "object" ? JSON.stringify(v) : v,
      ),
    );
    return r.rows[0].value;
  }
  reserve(job: Record<string, unknown>, pages: Partial<Page>[]) {
    return this.rpc<any>("ocr_reserve", [job, pages]);
  }
  uploaded(id: string, token: string) {
    return this.rpc<boolean>("ocr_uploaded", [id, token]);
  }
  async get(id: string, principal?: string) {
    const r = await this.db.query<Job>(
      "select * from ocr_jobs where id=$1 and not deleting" +
        (principal ? " and principal=$2" : ""),
      principal ? [id, principal] : [id],
    );
    return r.rows[0] ?? null;
  }
  async pages(id: string) {
    return (
      await this.db.query<Page>(
        "select * from ocr_pages where job_id=$1 order by position",
        [id],
      )
    ).rows;
  }
  claim() {
    return this.rpc<Job | null>("ocr_claim", [
      this.c.LEASE_SECONDS,
      this.c.MAX_ATTEMPTS,
      this.c.OCR_PROVIDER,
    ]);
  }
  renew(j: Job) {
    return this.rpc<boolean>("ocr_renew", [
      j.id,
      j.lease_token,
      this.c.LEASE_SECONDS,
    ]);
  }
  save(
    j: Job,
    p: Page,
    result: OcrResult | null,
    error: string | null,
    retry: boolean,
  ) {
    return this.rpc<boolean>("ocr_save_page", [
      j.id,
      j.lease_token,
      p.id,
      result,
      error,
      retry,
    ]);
  }
  finish(j: Job) {
    return this.rpc<boolean>("ocr_finish", [
      j.id,
      j.lease_token,
      this.c.MAX_ATTEMPTS,
      1,
    ]);
  }
  async ready() {
    await this.db.query("select id from ocr_jobs limit 1");
  }
  async cleanupCandidates() {
    return (await this.db.query<Job>("select * from ocr_cleanup_candidates()"))
      .rows;
  }
  async deleteJob(id: string) {
    await this.db.query("delete from ocr_jobs where id=$1 and deleting", [id]);
  }
}
export async function database(path?: string) {
  const db = new PGlite(path);
  await db.exec(
    `create role anon; create role authenticated; create role service_role bypassrls; create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);`,
  );
  for (const migration of [
    "202610310001_ocr.sql",
    "202610310002_clova_gemini.sql",
    "202611020001_analysis.sql",
  ])
    await db.exec(
      readFileSync(
        new URL(`../../../supabase/migrations/${migration}`, import.meta.url),
        "utf8",
      ),
    );
  return db;
}
export class MemoryStorage implements Storage {
  files = new Map<string, Buffer>();
  fail = false;
  async ready() {}
  async upload(path: string, b: Buffer) {
    if (this.fail) throw new ServiceError("STORAGE_UPLOAD_FAILED", true);
    this.files.set(path, b);
  }
  async download(path: string) {
    const b = this.files.get(path);
    if (!b) throw new ServiceError("STORAGE_DOWNLOAD_FAILED", true);
    return b;
  }
  async remove(paths: string[]) {
    if (this.fail) throw new ServiceError("STORAGE_DELETE_FAILED", true);
    for (const p of paths) this.files.delete(p);
  }
}
export async function seed(repo: PgRepo, pages = 1) {
  const id = randomUUID(),
    token = randomUUID();
  const records = Array.from({ length: pages }, (_, position) => {
    const pid = randomUUID();
    return {
      id: pid,
      position,
      page_key: "page-" + position,
      job_id: id,
      original_path: `${id}/${pid}/original.png`,
      processed_path: `${id}/${pid}/ocr.png`,
      image_info: {
        original: { width: 1000, height: 1000, orientation: 1, format: "png" },
        processed: { width: 1000, height: 1000, format: "png" as const },
        transform: {
          operation: "exif_auto_orient" as const,
          exifOrientation: 1,
          resize: false as const,
          crop: false as const,
        },
        warnings: [],
      },
    };
  });
  await repo.reserve(
    {
      id,
      principal: "alpha",
      idempotency_hash: randomUUID(),
      request_hash: "hash",
      document_id: "doc-1",
      document_type: "incoming_letter",
      provider: "mock",
      expires_at: new Date(Date.now() + 86400000).toISOString(),
      upload_until: new Date(Date.now() + 600000).toISOString(),
      upload_token: token,
    },
    records,
  );
  await repo.uploaded(id, token);
  return { id, records };
}
