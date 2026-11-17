import { dashboardAccess } from "../modules/dashboard/dashboard-access.middleware";
import { serveDashboard } from "./dashboard-static";
import { INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import helmet from "helmet";
import { SafeErrorFilter } from "./common/safe-error.filter";
export function configureHttp(
  app: INestApplication,
  mode: "full" | "ocr" | "dashboard" = "full",
  dashboardDirectory?: string,
  mvpEnabled = false,
  allowedOrigins: string[] = [],
) {
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allow: boolean) => void,
    ) => callback(null, !origin || allowedOrigins.includes(origin)),
    credentials: false,
    methods: ["GET", "HEAD", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Idempotency-Key"],
    maxAge: 600,
  });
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
  if (mode !== "ocr")
    app.use((req: any, res: any, next: any) => {
      if (
        mode === "full" &&
        mvpEnabled &&
        /^\/v1\/dashboard\/mvp(?:\/|$)/.test(req.path)
      )
        return next();
      return dashboardAccess(req, res, next);
    });
  app.useGlobalFilters(new SafeErrorFilter());
  if (mode !== "ocr") serveDashboard(app, dashboardDirectory);
  const config = new DocumentBuilder()
    .setTitle(
      mode === "full"
        ? "온기 API"
        : mode === "dashboard"
          ? "온기 대시보드 개발 API"
          : "온기 OCR 테스트 API",
    )
    .setDescription(
      mode === "dashboard"
        ? "대시보드 연결 확인용 개발 서버입니다. Supabase·OCR·분석 Worker를 실행하지 않습니다. 직원 인증과 업무 기능은 미구현입니다."
        : [
            "## 시작하기",
            "1. **Authorize**에 서버 API 키를 입력하세요. `.env`의 `API_KEYS` 안에 있는 비밀값이며, `Bearer` 접두사는 붙이지 않습니다. Gemini·CLOVA 키가 아닙니다.",
            mode === "full"
              ? "2. 사진 한 장만 확인하려면 **OCR 단일 테스트**를 사용하세요. 분석에 연결하려면 **OCR 작업**에서 영속 작업을 생성하고, 완료된 `jobId`와 `resultVersion`을 사용하세요."
              : "2. **OCR 단일 테스트**에서 파일 한 장을 선택해 실행하세요. 이 모드는 Supabase 없이 동작하며 작업 저장·편지 분석 API를 제공하지 않습니다.",
            mode === "full"
              ? "3. **편지 분석**은 현재 가이드 미등록 상태이므로 `blocked / GUIDELINE_NOT_CONFIGURED`를 반환합니다. 임의의 AI 판단을 만들지 않습니다."
              : "3. 성공 응답의 `text`가 최종 전사문입니다. 품질 경고와 불확실 구간은 원본과 확인하세요.",
            "사진 OCR은 서버 설정에 따라 외부 CLOVA·Gemini를 호출합니다. Execute를 다시 누르면 새 요청이 전송됩니다.",
          ].join("\n\n"),
    )
    .setVersion("1.2.0")
    .addServer("/", "현재 접속한 서버")
    .addTag(
      "OCR 단일 테스트",
      "사진 한 장을 바로 전사합니다. 이미지·결과를 저장하지 않습니다.",
    );
  if (mode !== "ocr")
    config.addTag(
      "대시보드 개발 기반",
      "연결 확인만 제공하며 직원 인증·업무 기능은 미구현입니다.",
    );
  if (mode === "full") {
    config
      .addTag(
        "OCR 작업",
        "여러 페이지를 저장하고 비동기로 처리합니다. 분석 입력으로 사용할 jobId를 생성합니다.",
      )
      .addTag(
        "편지 분석",
        "답장 전 고위험·답장 필요성 분석과 답장 후 재작성 검수를 접수·조회합니다.",
      );
  }
  config
    .addTag("상태 확인", "프로세스와 실행 모드별 준비 상태를 확인합니다.")
    .addApiKey(
      {
        type: "apiKey",
        in: "header",
        name: "X-API-Key",
        description:
          "API_KEYS에 등록한 서버 비밀값만 입력하세요. Bearer 접두사 없이 사용합니다.",
      },
      "apiKey",
    );
  const definition = config.build();
  if (mode === "dashboard")
    definition.tags = definition.tags?.filter(
      (t) => t.name !== "OCR 단일 테스트",
    );
  const doc = SwaggerModule.createDocument(app, definition);
  SwaggerModule.setup("docs", app, doc, {
    jsonDocumentUrl: "openapi.json",
    customSiteTitle:
      mode === "full"
        ? "온기 API 문서"
        : mode === "dashboard"
          ? "온기 대시보드 개발 문서"
          : "온기 OCR 테스트 문서",
    swaggerOptions: {
      filter: true,
      displayRequestDuration: true,
      docExpansion: "list",
      defaultModelsExpandDepth: -1,
      persistAuthorization: false,
      validatorUrl: null,
    },
  });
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
