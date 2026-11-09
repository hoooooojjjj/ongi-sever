import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app";
import { createOcrApp } from "../src/modules/ai/ocr/ocr-app";
import { loadOcrConfig } from "../src/modules/ai/ocr/ocr.config";
import { config } from "./support";

test("Swagger UI and JSON document expose API-key auth, upload controls and realistic analysis examples without network calls", async () => {
  const { app, doc } = await createApp(config(), { logger: false });
  await app.init();
  try {
    const http = app.getHttpServer();
    const ui = await request(http).get("/docs/").expect(200);
    assert.ok(ui.text.includes("온기 API 문서"));
    assert.equal(ui.headers["cache-control"], "no-store");
    await request(http).get("/docs/swagger-ui-bundle.js").expect(200);
    const init = await request(http)
      .get("/docs/swagger-ui-init.js")
      .expect(200);
    assert.match(init.text, /"persistAuthorization":\s*false/);
    assert.match(init.text, /"validatorUrl":\s*null/);
    assert.match(init.text, /"displayRequestDuration":\s*true/);
    assert.ok(!init.text.includes(config().keys.alpha));
    const json = await request(http).get("/openapi.json").expect(200);
    assert.equal(json.body.info.title, "온기 API");
    assert.equal(json.body.servers[0].url, "/");
    assert.equal(doc.components!.securitySchemes!.apiKey.type, "apiKey");
    assert.equal(
      (doc.components!.securitySchemes!.apiKey as any).name,
      "X-API-Key",
    );
    for (const [path, method] of [
      ["/v1/ocr/recognize", "post"],
      ["/v1/ocr/jobs", "post"],
      ["/v1/analysis/pre-reply", "post"],
      ["/v1/analysis/post-reply", "post"],
      ["/v1/analysis/jobs/{analysisJobId}", "get"],
    ]) {
      assert.deepEqual((doc.paths[path] as any)[method].security, [
        { apiKey: [] },
      ]);
    }
    const upload = (doc.paths["/v1/ocr/recognize"].post!.requestBody as any)
      .content["multipart/form-data"].schema;
    assert.equal(upload.properties.file.format, "binary");
    const multipart = (doc.paths["/v1/ocr/jobs"].post!.requestBody as any)
      .content["multipart/form-data"].schema;
    assert.deepEqual(
      JSON.parse(multipart.properties.metadata.example).pageIds,
      ["front"],
    );
    const pre = doc.paths["/v1/analysis/pre-reply"].post!;
    const body = (pre.requestBody as any).content["application/json"].schema;
    assert.equal(body.properties.resultVersion.example, 1);
    assert.match(body.properties.ocrJobId.example, /^[0-9a-f-]{36}$/);
    const blocked = (pre.responses["202"] as any).content["application/json"]
      .examples.guideMissing.value;
    assert.equal(blocked.status, "blocked");
    assert.deepEqual(Object.keys(blocked.analyses).sort(), [
      "replyNecessity",
      "risk",
    ]);
    assert.equal(blocked.analyses.risk.result, null);
    const post = (
      doc.paths["/v1/analysis/post-reply"].post!.responses["202"] as any
    ).content["application/json"].examples.guideMissing.value;
    assert.deepEqual(Object.keys(post.analyses), ["rewrite"]);
  } finally {
    await app.close();
  }
});

test("OCR-only Swagger documents only available routes and explains the standalone mode", async () => {
  const c = loadOcrConfig({
    API_KEYS: JSON.stringify({
      test: "swagger-ocr-only-synthetic-key-0000000",
    }),
    OCR_PROVIDER: "mock",
  });
  const { app, doc } = await createOcrApp(c, { logger: false });
  await app.init();
  try {
    const ui = await request(app.getHttpServer()).get("/docs/").expect(200);
    assert.ok(ui.text.includes("온기 OCR 테스트 문서"));
    assert.equal(doc.info.title, "온기 OCR 테스트 API");
    assert.ok(doc.info.description!.includes("Supabase 없이"));
    assert.ok(doc.paths["/v1/ocr/recognize"]);
    assert.ok(!doc.paths["/v1/analysis/pre-reply"]);
    assert.ok(!doc.paths["/v1/ocr/jobs"]);
    assert.deepEqual(
      doc.tags!.map((t) => t.name),
      ["OCR 단일 테스트", "상태 확인"],
    );
  } finally {
    await app.close();
  }
});
