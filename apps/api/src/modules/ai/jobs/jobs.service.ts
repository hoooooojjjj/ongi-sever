import {
  Injectable,
  Inject,
  BadRequestException,
  ConflictException,
  NotFoundException,
  PayloadTooLargeException,
} from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { Config } from "../../../platform/config";
import { CONFIG, REPOSITORY, STORAGE } from "../../../platform/common/tokens";
import { Repository, Storage } from "./jobs.types";
import { ImageProcessor } from "../ocr/image.processor";
const hash = (s: string | Buffer) =>
  createHash("sha256").update(s).digest("hex");
const metadataSchema = z
  .object({
    documentId: z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/),
    documentType: z.enum(["incoming_letter", "reply_letter"]),
    pageIds: z.array(z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/)).min(1),
  })
  .strict();
@Injectable()
export class JobsService {
  private readonly jobListeners = new Set<() => void>();
  constructor(
    @Inject(CONFIG) private c: Config,
    @Inject(REPOSITORY) private repo: Repository,
    @Inject(STORAGE) private storage: Storage,
    @Inject(ImageProcessor) private images: ImageProcessor,
  ) {}
  onJobCreated(listener: () => void) {
    this.jobListeners.add(listener);
    return () => {
      this.jobListeners.delete(listener);
    };
  }
  private notifyJobCreated() {
    for (const listener of this.jobListeners) listener();
  }
  async create(
    principal: string,
    key: string,
    body: unknown,
    files: Express.Multer.File[],
  ) {
    if (!key || !/^[\x21-\x7e]{1,128}$/.test(key))
      throw new BadRequestException("IDEMPOTENCY_KEY_REQUIRED");
    const parsed = metadataSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException("INVALID_METADATA");
    const m = parsed.data;
    if (
      !files?.length ||
      files.length !== m.pageIds.length ||
      new Set(m.pageIds).size !== m.pageIds.length
    )
      throw new BadRequestException("PAGE_MAPPING_INVALID");
    if (files.length > this.c.MAX_PAGES)
      throw new PayloadTooLargeException("PAGE_COUNT_LIMIT");
    const requestHash = hash(
      JSON.stringify({
        documentId: m.documentId,
        documentType: m.documentType,
        pageIds: m.pageIds,
        files: files.map((f) => hash(f.buffer)),
      }),
    );
    const prepared = [];
    let pixels = 0;
    for (const f of files) {
      const p = await this.images.prepare(f.buffer);
      pixels += p.info.original.width * p.info.original.height;
      if (pixels > this.c.MAX_TOTAL_PIXELS)
        throw new PayloadTooLargeException("TOTAL_PIXEL_LIMIT");
      prepared.push(p);
    }
    const id = randomUUID(),
      token = randomUUID(),
      uploadDeadline = Date.now() + this.c.UPLOAD_GRACE_SECONDS * 1000;
    const pages = prepared.map((p, i) => {
      const pid = randomUUID();
      return {
        id: pid,
        job_id: id,
        page_key: m.pageIds[i],
        position: i,
        original_path: `${id}/${pid}/original.${p.info.original.format}`,
        processed_path: `${id}/${pid}/ocr.png`,
        image_info: p.info,
      };
    });
    const reserved = await this.repo.reserve(
      {
        id,
        principal,
        idempotency_hash: hash(key),
        request_hash: requestHash,
        document_id: m.documentId,
        document_type: m.documentType,
        provider: this.c.OCR_PROVIDER,
        expires_at: new Date(
          Date.now() + this.c.RETENTION_DAYS * 86400000,
        ).toISOString(),
        upload_until: new Date(uploadDeadline).toISOString(),
        upload_token: token,
      },
      pages,
    );
    if (reserved.request_hash !== requestHash)
      throw new ConflictException("IDEMPOTENCY_KEY_CONFLICT");
    if (reserved.deleting)
      throw new ConflictException("JOB_DELETION_IN_PROGRESS");
    if (!reserved.fresh) {
      if (!reserved.uploaded)
        throw new ConflictException("UPLOAD_IN_PROGRESS_RETRY_LATER");
      return { jobId: reserved.id, reused: true };
    }
    // Failed/ambiguous requests leave a persistent manifest for cleanup (no untracked uploads).
    for (let i = 0; i < pages.length; i++) {
      if (Date.now() >= uploadDeadline)
        throw new ConflictException("UPLOAD_EXPIRED");

      await this.storage.upload(
        pages[i].original_path,
        prepared[i].original,
        prepared[i].info.original.format === "jpeg"
          ? "image/jpeg"
          : "image/png",
      );
      if (Date.now() >= uploadDeadline)
        throw new ConflictException("UPLOAD_EXPIRED");
      await this.storage.upload(
        pages[i].processed_path,
        prepared[i].processed,
        "image/png",
      );
    }
    if (!(await this.repo.uploaded(id, token)))
      throw new ConflictException("UPLOAD_EXPIRED");
    this.notifyJobCreated();
    return { jobId: id, reused: false };
  }
  async read(id: string, principal: string, includeResult: boolean) {
    const j = await this.repo.get(id, principal);
    if (!j || !j.uploaded_at || Date.parse(j.expires_at) <= Date.now())
      throw new NotFoundException("JOB_NOT_FOUND");
    const pages = await this.repo.pages(id);
    return {
      jobId: j.id,
      documentId: j.document_id,
      documentType: j.document_type,
      status: j.status,
      provider: j.provider,
      pipelineVersion: j.pipeline_version,
      resultVersion: j.result_version,
      createdAt: j.created_at,
      startedAt: j.started_at,
      completedAt: j.completed_at,
      expiresAt: j.expires_at,
      isCompleteTranscript: j.status === "completed",
      pages: pages.map((p) => ({
        pageId: p.id,
        pageKey: p.page_key,
        position: p.position,
        status: p.status,
        quality:
          p.result?.quality ??
          (p.image_info.warnings.length ? "needs_review" : "unverified"),
        warnings: p.result?.warnings ?? p.image_info.warnings,
        errorCode: p.error_code,
        ...(includeResult ? { imageInfo: p.image_info, result: p.result } : {}),
      })),
    };
  }
}
