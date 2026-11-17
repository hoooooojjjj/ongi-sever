import { ServiceUnavailableException } from "@nestjs/common";
import "reflect-metadata";
import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { createApp } from "../src/app";
import { config } from "./support";
import { MvpService } from "../src/modules/dashboard/mvp/service";
import { apiUrl } from "../../dashboard/src/shared/api/url";
import { loadConfig, parseOrigins } from "../src/platform/config";
import { SupabaseMvpBucket } from "../src/modules/dashboard/mvp/bucket";
import { releaseInfo } from "../src/platform/release";

test("deployment release uses Railway's Git commit ahead of the image fallback", () => {
  const previous = process.env.RAILWAY_GIT_COMMIT_SHA;
  process.env.RAILWAY_GIT_COMMIT_SHA = "a".repeat(40);
  try {
    assert.deepEqual(releaseInfo(), { revision: "a".repeat(40) });
  } finally {
    if (previous === undefined) delete process.env.RAILWAY_GIT_COMMIT_SHA;
    else process.env.RAILWAY_GIT_COMMIT_SHA = previous;
  }
});

test("deployment permits only exact configured browser origins, supports multipart headers and keeps API errors as JSON", async () => {
  const { app } = await createApp(
    config({ CORS_ALLOWED_ORIGINS: "https://ongi.example" }),
    { logger: false },
  );
  try {
    await app.init();
    const http = request(app.getHttpServer());
    const allowed = await http
      .options("/v1/dashboard/mvp/assets")
      .set("Origin", "https://ongi.example")
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "content-type,idempotency-key")
      .expect(204);
    assert.equal(
      allowed.headers["access-control-allow-origin"],
      "https://ongi.example",
    );
    assert.match(
      allowed.headers["access-control-allow-headers"],
      /Idempotency-Key/i,
    );
    assert.equal(
      allowed.headers["access-control-allow-credentials"],
      undefined,
    );
    const forbidden = await http
      .get("/health/live")
      .set("Origin", "https://ongi.example.attacker.invalid")
      .expect(200);
    assert.equal(forbidden.headers["access-control-allow-origin"], undefined);
    await http
      .get("/v1/unknown")
      .set("Accept", "application/json")
      .expect(404)
      .expect("Content-Type", /json/);
  } finally {
    await app.close();
  }
});
test("deployment readiness invokes the business check only in MVP and does not invoke AI", async () => {
  const c = config({ MVP_ENABLED: "true" });
  let calls = 0;
  const { app } = await createApp(c, {
    logger: false,
    repo: { ready: async () => {} } as any,
    storage: { ready: async () => {} } as any,
    analysisRepo: { ready: async () => {} } as any,
  });
  const business = app.get(MvpService);
  business.ready = async () => {
    calls++;
    throw new ServiceUnavailableException("MVP_SCHEMA_NOT_READY");
  };
  try {
    await app.init();
    await request(app.getHttpServer()).get("/health/ready").expect(503);
    assert.equal(calls, 1);
    business.ready = async () => {
      calls++;
    };
    await request(app.getHttpServer()).get("/health/ready").expect(200);
    const response = await request(app.getHttpServer())
      .get("/health/release")
      .expect(200);
    assert.deepEqual(Object.keys(response.body), ["revision"]);
  } finally {
    await app.close();
  }
});
test("deployment readiness SQL is read-only and detects missing business schema or maintenance mode", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role;",
    );
    for (const name of [
      "202611180001_service_mvp.sql",
      "202611180002_deployment_readiness.sql",
    ])
      await db.exec(
        readFileSync(
          new URL("../../../supabase/migrations/" + name, import.meta.url),
          "utf8",
        ),
      );
    const ready = async () =>
      (await db.query<any>("select service_deployment_ready() value")).rows[0]
        .value;
    assert.equal(await ready(), true);
    await db.exec("update service_control set maintenance=true");
    assert.equal(await ready(), false);
    await db.exec(
      "update service_control set maintenance=false;alter table service_run_attempts rename to temporarily_missing",
    );
    assert.equal(await ready(), false);
    await db.exec(
      "alter table temporarily_missing rename to service_run_attempts;set role anon",
    );
    await assert.rejects(ready());
  } finally {
    await db.close();
  }
});
test("deployment public URL configuration preserves local proxy and rejects credentials, paths, and non-exact origins", () => {
  assert.equal(
    apiUrl("/v1/dashboard/mvp/config", ""),
    "/v1/dashboard/mvp/config",
  );
  assert.equal(
    apiUrl("/v1/dashboard/mvp/config", "https://api.example"),
    "https://api.example/v1/dashboard/mvp/config",
  );
  for (const origin of [
    "https://key:secret@api.example",
    "https://api.example/",
    "https://api.example/path",
    "data:text/plain,test",
  ])
    assert.throws(() => apiUrl("/v1/dashboard/mvp/config", origin));
  assert.throws(() => apiUrl("https://evil.invalid", "https://api.example"));
  assert.deepEqual(parseOrigins("https://one.example, https://two.example"), [
    "https://one.example",
    "https://two.example",
  ]);
  assert.throws(() =>
    loadConfig({ ...process.env, CORS_ALLOWED_ORIGINS: "*" }),
  );
});
test("deployment bucket readiness refuses a public bucket without downloading or signing a photo", async () => {
  let accessed = false;
  const bucket = new SupabaseMvpBucket(
    {
      storage: {
        getBucket: async () => ({ data: { public: true }, error: null }),
        from: () => {
          accessed = true;
          throw new Error("must not access");
        },
      },
    } as any,
    "service-private",
  );
  await assert.rejects(bucket.ready(), /MVP_PRIVATE_BUCKET_REQUIRED/);
  assert.equal(accessed, false);
});
