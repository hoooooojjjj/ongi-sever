// Isolated browser-test server: memory business store, synthetic OCR/analysis, no Supabase or paid calls.
import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { MvpModule } from "../src/modules/dashboard/mvp/module";
import { MemoryMvpStore } from "../src/modules/dashboard/mvp/store";
import { AiGateway } from "../src/modules/ai";
import { ImageProcessor } from "../src/modules/ai/ocr/image.processor";
import { config } from "./support";
import { configureHttp } from "../src/platform/http-setup";
import { randomUUID } from "node:crypto";
const c = config({
  MVP_ENABLED: "true",
  WORKER_ENABLED: "true",
  POLL_MS: "100",
});
const images = new ImageProcessor(c),
  objects = new Map<string, Buffer>(),
  ocrJobs = new Map<string, any>();
const gateway = {
  validateImage: (b: Buffer) => images.prepare(b),
  requestOcr: async (_p: string, _k: string, m: any) => {
    const jobId = randomUUID();
    ocrJobs.set(jobId, {
      status: "completed",
      pages: m.pageIds.map((_: string, i: number) => ({
        result: {
          text: `합성 사진 OCR ${i + 1}: 친구와의 관계가 고민이에요.`,
          quality: "unverified",
          warnings: [],
          uncertain: [],
        },
      })),
    });
    return { jobId };
  },
  getOcrResult: async (_p: string, id: string) => ocrJobs.get(id),
  analyzeSnapshot: async (kind: string, docs: any[]) => ({
    analyzer: {
      analyzerVersion: "browser-stub",
      guidelineVersion: "temporary-browser-only",
    },
    result: {
      recommendation:
        kind === "risk"
          ? "no_signal_detected"
          : kind === "rewrite"
            ? "pass_suggested"
            : "reply_needed",
      summary: "합성 브라우저 테스트 결과",
      confidence: null,
      evidence: [
        {
          source: kind === "rewrite" ? "reply" : "incoming",
          pageId: docs.at(-1).pages[0].pageId,
          start: 0,
          end: docs.at(-1).pages[0].text.length,
          quote: docs.at(-1).pages[0].text,
          guidelineClauseId: kind === "rewrite" ? "W2" : "T1",
        },
      ],
      ...(kind === "rewrite"
        ? {
            checks: ["W1", "W2", "W3", "W4"].map((criterionId) => ({
              criterionId,
              status: "met",
              explanation: "합성 테스트",
              evidence: [],
            })),
          }
        : {}),
    },
  }),
};
@Module({
  providers: [{ provide: AiGateway, useValue: gateway }],
  exports: [AiGateway],
})
class StubAi {}
@Module({
  imports: [
    MvpModule.register({ module: StubAi }, c, {
      store: new MemoryMvpStore(),
      bucket: {
        upload: async (p, b) => {
          objects.set(p, b);
        },
        read: async (p) => objects.get(p)!,
        url: async (p) =>
          "data:image/png;base64," + objects.get(p)!.toString("base64"),
      },
    }),
  ],
})
class BrowserTestApp {}
async function main() {
  const app = await NestFactory.create(BrowserTestApp, {
    logger: false,
    bodyParser: false,
  });
  configureHttp(app, "full", undefined, true, [
    process.env.BROWSER_WEB_ORIGIN ?? "",
  ]);
  await app.listen(0, "127.0.0.1");
  console.log(JSON.stringify({ port: app.getHttpServer().address().port }));
}
void main();
