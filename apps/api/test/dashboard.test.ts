import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Module, Controller, Get, Inject, Injectable } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { createDashboardDevApp } from "../src/platform/dashboard-dev-app";
import { configureHttp } from "../src/platform/http-setup";
import { AiGateway, AiModule } from "../src/modules/ai";
import { DashboardModule } from "../src/modules/dashboard/dashboard.module";
import { createApp } from "../src/app";
import { config } from "./support";
import { getDashboardConnection } from "../../dashboard/src/shared/api/client";

const connection = {
  service: "ongi-dashboard",
  status: "ok",
  authentication: "not_configured",
  businessFeatures: "not_implemented",
};

test("dashboard development app runs without external configuration or fetch and exposes only its own routes", async () => {
  const previous = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("EXTERNAL_CALL_FORBIDDEN");
  };
  const { app, doc } = await createDashboardDevApp(false);
  try {
    await app.init();
    assert.deepEqual(
      (
        await request(app.getHttpServer())
          .get("/v1/dashboard/status")
          .expect(200)
      ).body,
      connection,
    );
    const ready = await request(app.getHttpServer())
      .get("/health/ready")
      .expect(200);
    assert.equal(ready.body.mode, "dashboard_development");
    assert.equal(ready.body.externalServicesChecked, false);
    await request(app.getHttpServer()).get("/v1/ocr/jobs/example").expect(404);
    await request(app.getHttpServer())
      .post("/v1/analysis/pre-reply")
      .send({})
      .expect(404);
    assert.ok(doc.paths["/v1/dashboard/status"]);
    assert.ok(!doc.paths["/v1/ocr/recognize"]);
    assert.ok(!doc.paths["/v1/analysis/pre-reply"]);
  } finally {
    await app.close();
    globalThis.fetch = previous;
  }
});

@Controller("v1/dashboard")
class UnprotectedFutureController {
  @Get("letters") letters() {
    return { secret: "this must never be sent" };
  }
}

test("new dashboard controllers fail closed even without guards, including case variants and API-key attempts", async () => {
  @Module({ controllers: [UnprotectedFutureController] })
  class FutureModule {}
  const app = await NestFactory.create(FutureModule, { logger: false });
  configureHttp(app, "dashboard");
  await app.init();
  try {
    for (const path of [
      "/v1/dashboard/letters",
      "/V1/DASHBOARD/LETTERS",
      "/v1/dashboard/letters/",
    ]) {
      const response = await request(app.getHttpServer())
        .get(path)
        .set("X-API-Key", config().keys.alpha)
        .expect(503);
      assert.deepEqual(response.body, {
        statusCode: 503,
        error: "DASHBOARD_AUTH_NOT_CONFIGURED",
      });
    }
    await request(app.getHttpServer()).post("/v1/dashboard/status").expect(503);
  } finally {
    await app.close();
  }
});

test("SPA fallback stays under /dashboard and never converts API failures or missing assets into HTML", async () => {
  const directory = mkdtempSync(join(tmpdir(), "ongi-spa-"));
  writeFileSync(
    join(directory, "index.html"),
    '<html><body>starter-test<script src="/dashboard/assets/test.js"></script></body></html>',
  );
  mkdirSync(join(directory, "assets"));
  writeFileSync(join(directory, "assets/test.js"), "console.log(1)");
  const { app } = await createDashboardDevApp(false, directory);
  await app.init();
  try {
    for (const path of ["/dashboard/", "/dashboard/nested/route"]) {
      const response = await request(app.getHttpServer())
        .get(path)
        .set("Accept", "text/html")
        .expect(200);
      assert.ok(response.text.includes("starter-test"));
      assert.match(response.headers["content-type"], /text\/html/);
    }
    await request(app.getHttpServer())
      .get("/dashboard/missing.js")
      .set("Accept", "text/html")
      .expect(404);
    const missing = await request(app.getHttpServer())
      .get("/v1/unknown")
      .set("Accept", "text/html")
      .expect(404);
    assert.match(missing.headers["content-type"], /application\/json/);
    const blocked = await request(app.getHttpServer())
      .get("/v1/dashboard/letters")
      .set("Accept", "text/html")
      .expect(503);
    assert.match(blocked.headers["content-type"], /application\/json/);
    await request(app.getHttpServer())
      .get("/dashboard/assets/test.js")
      .expect(200);
  } finally {
    await app.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("full server adds the public dashboard status without changing AI API authentication; gateway validates inputs", async () => {
  const { app } = await createApp(config(), { logger: false });
  await app.init();
  try {
    await request(app.getHttpServer()).get("/v1/dashboard/status").expect(200);
    await request(app.getHttpServer())
      .post("/v1/analysis/pre-reply")
      .send({})
      .expect(401);
    const gateway = app.get(AiGateway);
    assert.throws(
      () =>
        gateway.requestPreReply("alpha", {
          ocrJobId: "invalid",
          resultVersion: 1,
        }),
      /INVALID_ANALYSIS_REQUEST/,
    );
    assert.throws(
      () => gateway.requestPostReply("alpha", {}),
      /INVALID_ANALYSIS_REQUEST/,
    );
  } finally {
    await app.close();
  }
});

test("browser API adapter distinguishes valid status, HTTP errors and malformed responses", async () => {
  const previous = globalThis.fetch;
  try {
    globalThis.fetch = async () => Response.json(connection);
    assert.deepEqual(await getDashboardConnection(), connection);
    globalThis.fetch = async () =>
      Response.json(
        { statusCode: 503, error: "DASHBOARD_AUTH_NOT_CONFIGURED" },
        { status: 503 },
      );
    await assert.rejects(
      () => getDashboardConnection(),
      /DASHBOARD_AUTH_NOT_CONFIGURED/,
    );
    globalThis.fetch = async () => new Response("<html>wrong route</html>");
    await assert.rejects(() => getDashboardConnection());
    globalThis.fetch = async () => Response.json({ status: "ok" });
    await assert.rejects(
      () => getDashboardConnection(),
      /INVALID_DASHBOARD_RESPONSE/,
    );
  } finally {
    globalThis.fetch = previous;
  }
});

@Injectable()
class GatewayConsumer {
  constructor(@Inject(AiGateway) readonly gateway: AiGateway) {}
}
test("dashboard module can inject the one configured public AI gateway without importing AI internals", async () => {
  @Module({
    imports: [DashboardModule.withAi(AiModule.register(config()))],
    providers: [GatewayConsumer],
  })
  class CompositionModule {}
  const app = await NestFactory.create(CompositionModule, { logger: false });
  try {
    await app.init();
    assert.equal(app.get(GatewayConsumer).gateway, app.get(AiGateway));
  } finally {
    await app.close();
  }
});
