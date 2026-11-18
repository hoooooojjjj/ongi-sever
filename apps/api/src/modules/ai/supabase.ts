import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { Config } from "../../platform/config";
import { Job, Page, Repository, Storage } from "./jobs/jobs.types";
import { OcrResult } from "./ocr/ocr.types";
import { ServiceError } from "../../platform/common/service-error";
/** Preserve safe database diagnostics without logging SQL, credentials or letter content. */
export function ocrDatabaseError(operation: string, error: { code?: string }) {
  const code =
    error.code && /^[A-Z0-9]{5,12}$/.test(error.code) ? error.code : "UNKNOWN";
  return new ServiceError(
    `OCR_DB_${operation.toUpperCase()}_${code}`,
    code.startsWith("08") || code.startsWith("53") || code.startsWith("57"),
  );
}
export function client(c: Config) {
  return createClient(c.SUPABASE_URL, c.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          signal: AbortSignal.timeout(30000),
          redirect: "error",
        }),
    },
  });
}
export class SupabaseRepository implements Repository {
  constructor(
    public db: SupabaseClient,
    private c: Config,
  ) {}
  private async rpc<T>(
    name: string,
    args: Record<string, unknown> = {},
  ): Promise<T> {
    const { data, error } = await this.db.rpc(name, args);
    if (error) throw ocrDatabaseError(name, error);
    return data as T;
  }
  reserve(job: Record<string, unknown>, pages: Partial<Page>[]) {
    return this.rpc<{
      id: string;
      fresh: boolean;
      request_hash: string;
      uploaded: boolean;
      deleting: boolean;
    }>("ocr_reserve", { p_job: job, p_pages: pages });
  }
  uploaded(id: string, token: string) {
    return this.rpc<boolean>("ocr_uploaded", { p_id: id, p_token: token });
  }
  async get(id: string, principal?: string): Promise<Job | null> {
    let q = this.db
      .from("ocr_jobs")
      .select("*")
      .eq("id", id)
      .eq("deleting", false);
    if (principal) q = q.eq("principal", principal);
    const { data, error } = await q.maybeSingle();
    if (error) throw ocrDatabaseError("get_job", error);
    return data;
  }
  async pages(id: string): Promise<Page[]> {
    const { data, error } = await this.db
      .from("ocr_pages")
      .select("*")
      .eq("job_id", id)
      .order("position");
    if (error) throw ocrDatabaseError("get_pages", error);
    return data;
  }
  claim() {
    return this.rpc<Job | null>("ocr_claim", {
      p_lease: this.c.LEASE_SECONDS,
      p_max: this.c.MAX_ATTEMPTS,
      p_provider: this.c.OCR_PROVIDER,
    });
  }
  renew(j: Job) {
    return this.rpc<boolean>("ocr_renew", {
      p_id: j.id,
      p_token: j.lease_token,
      p_lease: this.c.LEASE_SECONDS,
    });
  }
  save(
    j: Job,
    p: Page,
    result: OcrResult | null,
    error: string | null,
    retry: boolean,
  ) {
    return this.rpc<boolean>("ocr_save_page", {
      p_id: j.id,
      p_token: j.lease_token,
      p_page: p.id,
      p_result: result,
      p_error: error,
      p_retry: retry,
    });
  }
  finish(j: Job) {
    return this.rpc<boolean>("ocr_finish", {
      p_id: j.id,
      p_token: j.lease_token,
      p_max: this.c.MAX_ATTEMPTS,
      p_delay: Math.min(
        3600,
        this.c.RETRY_BASE_SECONDS * 2 ** (j.attempts - 1),
      ),
    });
  }
  async ready() {
    const { error } = await this.db.from("ocr_jobs").select("id").limit(1);
    if (error) throw new ServiceError("DB_UNAVAILABLE");
  }
  cleanupCandidates() {
    return this.rpc<Job[]>("ocr_cleanup_candidates");
  }
  async deleteJob(id: string) {
    const { error } = await this.db
      .from("ocr_jobs")
      .delete()
      .eq("id", id)
      .eq("deleting", true);
    if (error) throw new ServiceError("DB_UNAVAILABLE");
  }
}
export class SupabaseStorage implements Storage {
  constructor(
    public db: SupabaseClient,
    private c: Config,
  ) {}
  private valid(path: string) {
    if (
      !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/(original\.(jpeg|png)|ocr\.png)$/.test(
        path,
      )
    )
      throw new ServiceError("INVALID_STORAGE_PATH");
  }
  async upload(path: string, body: Buffer, type: string) {
    this.valid(path);
    const { error } = await this.db.storage
      .from(this.c.STORAGE_BUCKET)
      .upload(path, body, { contentType: type, upsert: false });
    if (error) throw new ServiceError("STORAGE_UPLOAD_FAILED", true);
  }
  async download(path: string) {
    this.valid(path);
    const { data, error } = await this.db.storage
      .from(this.c.STORAGE_BUCKET)
      .download(path);
    if (error || !data) throw new ServiceError("STORAGE_DOWNLOAD_FAILED", true);
    return Buffer.from(await data.arrayBuffer());
  }
  async remove(paths: string[]) {
    for (const path of paths) this.valid(path);
    if (!paths.length) return;
    const { error } = await this.db.storage
      .from(this.c.STORAGE_BUCKET)
      .remove(paths);
    if (error) throw new ServiceError("STORAGE_DELETE_FAILED", true);
  }
  async ready() {
    const { data, error } = await this.db.storage.getBucket(
      this.c.STORAGE_BUCKET,
    );
    if (error || !data || data.public)
      throw new ServiceError("STORAGE_PRIVATE_BUCKET_REQUIRED");
  }
}
// DB manifest exists before uploading. Cleanup deletes files first, then the manifest.
export async function cleanup(repo: Repository, storage: Storage) {
  let removedJobs = 0,
    failedJobs = 0;
  for (const job of await repo.cleanupCandidates()) {
    try {
      const pages = await repo.pages(job.id);
      await storage.remove(
        pages.flatMap((p) => [p.original_path, p.processed_path]),
      );
      await repo.deleteJob(job.id);
      removedJobs++;
    } catch {
      failedJobs++; /* Keep deleting=true manifest for the next cleanup run. */
    }
  }
  return { removedJobs, failedJobs };
}
