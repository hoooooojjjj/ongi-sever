import { ServiceUnavailableException } from "@nestjs/common";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Bucket } from "./service";
export class SupabaseMvpBucket implements Bucket {
  constructor(
    private db: SupabaseClient,
    private name: string,
  ) {}
  private checkedAt = 0;
  private checking?: Promise<void>;
  private urls = new Map<string, { url: string; until: number }>();
  private async privateBucket() {
    if (Date.now() - this.checkedAt < 30000) return;
    if (!this.checking)
      this.checking = (async () => {
        const { data, error } = await this.db.storage.getBucket(this.name);
        if (error || !data || data.public)
          throw new ServiceUnavailableException("MVP_PRIVATE_BUCKET_REQUIRED");
        this.checkedAt = Date.now();
      })().finally(() => {
        this.checking = undefined;
      });
    return this.checking;
  }
  async ready() {
    this.checkedAt = 0;
    await this.privateBucket();
  }
  async upload(path: string, bytes: Buffer, type: string) {
    await this.privateBucket();
    const { error } = await this.db.storage
      .from(this.name)
      .upload(path, bytes, { contentType: type, upsert: true });
    if (error) throw new ServiceUnavailableException("MVP_STORAGE_UNAVAILABLE");
  }
  async read(path: string) {
    await this.privateBucket();
    const { data, error } = await this.db.storage
      .from(this.name)
      .download(path);
    if (error || !data)
      throw new ServiceUnavailableException("MVP_STORAGE_UNAVAILABLE");
    return Buffer.from(await data.arrayBuffer());
  }
  async remove(path: string) {
    await this.privateBucket();
    const { error } = await this.db.storage.from(this.name).remove([path]);
    if (error) throw new ServiceUnavailableException("MVP_STORAGE_UNAVAILABLE");
    this.urls.delete(path);
  }
  async url(path: string) {
    await this.privateBucket();
    const cached = this.urls.get(path);
    if (cached && cached.until > Date.now()) return cached.url;
    const { data, error } = await this.db.storage
      .from(this.name)
      .createSignedUrl(path, 300);
    if (error || !data)
      throw new ServiceUnavailableException("MVP_STORAGE_UNAVAILABLE");
    this.urls.set(path, { url: data.signedUrl, until: Date.now() + 240000 });
    return data.signedUrl;
  }
}
