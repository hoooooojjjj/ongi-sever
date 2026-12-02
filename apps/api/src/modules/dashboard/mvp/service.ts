import { Config } from "../../../platform/config";
import { CONFIG } from "../../../platform/common/tokens";
import {
  ConflictException,
  Injectable,
  Inject,
  BadRequestException,
  Optional,
  PayloadTooLargeException,
} from "@nestjs/common";
import { randomUUID, createHash } from "node:crypto";
import type { MvpEnvelope, MvpDocument } from "@ongi/contracts";
import { Store, UnitOfWork, tables, Table, Rows } from "./store";
import {
  CLAIM_AUTO_RELEASE_MS,
  commands,
  commandEnvelope,
  execute,
  expireStaleClaims,
  actors,
  fail,
  hash,
  reviewToken,
} from "./domain";
export const MVP_STORE = Symbol("MVP_STORE");
export const MVP_BUCKET = Symbol("MVP_BUCKET");
export interface Bucket {
  ready?(): Promise<void>;
  upload(path: string, bytes: Buffer, type: string): Promise<void>;
  read(path: string): Promise<Buffer>;
  url(path: string): Promise<string>;
  remove(path: string): Promise<void>;
}
@Injectable()
export class MvpService {
  private inflightSnapshotLoad?: Promise<Rows>;
  private inflightExpireClaims?: Promise<void>;
  private readonly workListeners = new Set<() => void>();
  constructor(
    @Inject(MVP_STORE) readonly store: Store,
    @Inject(MVP_BUCKET) readonly bucket: Bucket,
    @Optional()
    @Inject(CONFIG)
    private readonly limits: Pick<Config, "MAX_PAGES" | "MAX_TOTAL_PIXELS"> = {
      MAX_PAGES: 10,
      MAX_TOTAL_PIXELS: 50000000,
    },
  ) {}
  onWorkQueued(listener: () => void) {
    this.workListeners.add(listener);
    return () => {
      this.workListeners.delete(listener);
    };
  }
  private notifyWorkQueued() {
    for (const listener of this.workListeners) listener();
  }
  private loadSnapshotRows() {
    if (!this.inflightSnapshotLoad) {
      const load = this.store.load().finally(() => {
        if (this.inflightSnapshotLoad === load) {
          this.inflightSnapshotLoad = undefined;
        }
      });
      this.inflightSnapshotLoad = load;
    }
    return this.inflightSnapshotLoad;
  }
  async ready() {
    await Promise.all([
      this.store.ready ? this.store.ready() : this.store.load().then(() => {}),
      this.bucket.ready?.(),
    ]);
  }
  async transaction<T>(fn: (u: UnitOfWork) => T | Promise<T>) {
    const u = new UnitOfWork(await this.store.load());
    const value = await fn(u);
    if (u.writes.size === 0) return value;
    await this.store.commit(
      [...u.reads.values()],
      [...u.writes.values()].sort(
        (a, b) => tables.indexOf(a.table) - tables.indexOf(b.table),
      ),
    );
    this.inflightSnapshotLoad = undefined;
    return value;
  }
  async command(name: string, body: unknown) {
    const p = commandEnvelope.safeParse(body);
    if (!p.success || !Object.hasOwn(commands, name))
      throw new BadRequestException("INVALID_MVP_REQUEST");
    const { actor, requestId, versions, args } = p.data;
    const fingerprint = hash({ actor, name, args });
    const result = await this.transaction((u) => {
      const prior = u.get("requests", requestId);
      if (prior) {
        if (prior.hash !== fingerprint)
          throw new ConflictException("MVP_IDEMPOTENCY_CONFLICT");
        return prior.result;
      }
      const input = commands[name as keyof typeof commands].safeParse(args);
      if (!input.success) throw new BadRequestException("INVALID_MVP_REQUEST");
      const payload: any = input.data;
      const sources =
        name === "intake"
          ? payload.letters.map((l: any) => l.content)
          : name === "submitReply"
            ? [payload.content]
            : [];
      for (const source of sources) {
        if (source.pages?.length > this.limits.MAX_PAGES)
          throw new PayloadTooLargeException("PAGE_COUNT_LIMIT");
        let pixels = 0;
        for (const p of source.pages ?? [])
          pixels += u.get("assets", p.assetId)?.pixels ?? 0;
        if (pixels > this.limits.MAX_TOTAL_PIXELS)
          throw new PayloadTooLargeException("TOTAL_PIXEL_LIMIT");
      }
      const result = execute(
        u,
        name as keyof typeof commands,
        args,
        actor,
        versions,
      );
      u.put("requests", { id: requestId, hash: fingerprint, result });
      return result;
    });
    if (["intake", "submitReply", "retry"].includes(name))
      this.notifyWorkQueued();
    return result;
  }
  async snapshot(actor = "staff"): Promise<MvpEnvelope> {
    fail(
      actors.some((a) => a.id === actor),
      "MVP_UNKNOWN_ACTOR",
    );
    let rows = await this.loadSnapshotRows();
    const nowMs = Date.now();
    const hasExpiredClaim = rows.letters.some((r) => {
      if (r.data?.status !== "claimed") return false;
      const ref = r.data.selectedAt ?? r.data.lastOpenedAt;
      const refMs = ref ? Date.parse(ref) : NaN;
      return !Number.isNaN(refMs) && nowMs - refMs >= CLAIM_AUTO_RELEASE_MS;
    });
    if (hasExpiredClaim) {
      if (!this.inflightExpireClaims) {
        const expire = this.transaction((u) => {
          expireStaleClaims(u, nowMs);
        })
          .catch((e) => {
            if (!(e instanceof ConflictException)) throw e;
          })
          .finally(() => {
            if (this.inflightExpireClaims === expire) {
              this.inflightExpireClaims = undefined;
            }
          });
        this.inflightExpireClaims = expire;
      }
      await this.inflightExpireClaims;
      this.inflightSnapshotLoad = undefined;
      rows = await this.loadSnapshotRows();
    }
    const data = (t: Table) => rows[t].map((r) => structuredClone(r.data));
    const documents = data("documents") as MvpDocument[];
    const urls = new Map<string, string>();
    await Promise.all(
      documents
        .flatMap((d) => d.pages)
        .filter((p) => p.path)
        .map(async (p) => {
          if (!urls.has(p.path!))
            urls.set(p.path!, await this.bucket.url(p.path!));
        }),
    );
    const hydrate = (entity: any) => {
      const row = rows[entity.claimId ? "replies" : "letters"].find(
        (r) => r.id === entity.id,
      );
      entity.reviewToken = reviewToken(entity.id, row?.revision ?? 0);
      const d = documents.find((d) => d.id === entity.documentId);
      if (d)
        entity.pages = d.pages.map((p) => ({
          id: p.id,
          name: p.name,
          src: p.path ? urls.get(p.path) : "",
        }));
      for (const old of entity.previousVersions ?? []) {
        const od = documents.find((d) => d.id === old.documentId);
        if (od)
          old.pages = od.pages.map((p) => ({
            id: p.id,
            name: p.name,
            src: p.path ? urls.get(p.path) : "",
          }));
      }
      return entity;
    };
    const receipt = data("receipts").find((x) => x.actor === actor);
    return {
      state: {
        version: 3,
        now: new Date().toISOString(),
        folders: data("folders"),
        letters: data("letters").map(hydrate),
        replies: data("replies").map(hydrate),
        meetings: data("meetings"),
        imports: [],
        inbox: {
          folderIds: receipt?.folderIds ?? [],
          replyVersions: receipt?.replyVersions ?? {},
        },
      },
      versions: Object.fromEntries(
        Object.values(rows)
          .flat()
          .map((r) => [r.id, r.revision]),
      ),
      runs: data("runs"),
      documents: documents.map((d) => ({
        ...d,
        pages: d.pages.map(({ path, ...p }) => p),
      })),
      actors: actors as MvpEnvelope["actors"],
    };
  }
  async upload(
    bytes: Buffer,
    type: string,
    name: string,
    pixels = 0,
    id: string = randomUUID(),
  ) {
    const digest = createHash("sha256").update(bytes).digest("hex");
    const path = `assets/${id}/original.${type === "image/jpeg" ? "jpg" : "png"}`;
    const ready = await this.transaction((u) => {
      const prior = u.get("assets", id);
      if (prior) {
        if (prior.digest !== digest || prior.type !== type)
          throw new ConflictException("MVP_ASSET_CONFLICT");
        return prior.status === "ready";
      }
      u.put("assets", {
        id,
        path,
        pixels,
        type,
        digest,
        name: name.slice(0, 200),
        status: "uploading",
        createdAt: new Date().toISOString(),
      });
      return false;
    });
    if (!ready) {
      await this.bucket.upload(path, bytes, type);
      await this.transaction((u) => {
        const asset = u.get("assets", id);
        asset.status = "ready";
        u.put("assets", asset);
      });
    }
    return { assetId: id };
  }
}
