import { INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import helmet from "helmet";
import { SafeErrorFilter } from "./common/safe-error.filter";
export function configureHttp(app: INestApplication) {
  app.use(helmet());
  app.use(
    (
      _req: unknown,
      res: { setHeader(name: string, value: string): void },
      next: () => void,
    ) => {
      res.setHeader("Cache-Control", "no-store");
      next();
    },
  );
  app.useGlobalFilters(new SafeErrorFilter());
  const doc = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle("Ongi OCR API")
      .setDescription(
        "Handwriting transcription with human review. Direct OCR and durable job APIs.",
      )
      .setVersion("1.1.0")
      .addApiKey({ type: "apiKey", in: "header", name: "X-API-Key" }, "apiKey")
      .build(),
  );
  SwaggerModule.setup("docs", app, doc, { jsonDocumentUrl: "openapi.json" });
  app.enableShutdownHooks();
  return { app, doc };
}
export async function listen(app: INestApplication, port: number) {
  await app.listen(port, "0.0.0.0");
  const server = app.getHttpServer();
  server.requestTimeout = 120000;
  server.headersTimeout = 15000;
  server.maxConnections = 100;
}
