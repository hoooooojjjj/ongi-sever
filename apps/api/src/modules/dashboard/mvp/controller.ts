import { z } from "zod";
import { commands } from "./domain";
import {
  Body,
  Controller,
  Get,
  Post,
  Param,
  Query,
  Inject,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
  HttpCode,
  Headers,
  NotFoundException,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { MvpService } from "./service";
import { AiGateway } from "../../ai/index";
import { Config } from "../../../platform/config";
import { CONFIG } from "../../../platform/common/tokens";
@ApiTags("MVP 업무 (인증 없음)")
@Controller("v1/dashboard/mvp")
export class MvpController {
  constructor(
    @Inject(MvpService) private service: MvpService,
    @Inject(AiGateway) private ai: AiGateway,
    @Inject(CONFIG) private config: Config,
  ) {}
  @Get("config")
  @ApiOperation({ summary: "공유 테스트 공간 설정·시연용 참여자" })
  configView() {
    return {
      enabled: this.config.MVP_ENABLED,
      authentication: "none_test_only",
      maxPages: this.config.MAX_PAGES,
      maxFileBytes: this.config.MAX_FILE_BYTES,
      retention: "manual",
      temporaryTextInput: true,
    };
  }
  @Get("snapshot")
  @ApiOperation({
    summary: "역할 화면용 공유 업무 상태·문서·개별 처리 결과 조회",
    description:
      "MVP 소규모 공유 공간용 초기 캐시입니다. 비밀키는 포함하지 않습니다. actor는 인증이 아닌 시연 식별자입니다.",
  })
  @ApiResponse({
    status: 200,
    description: "상태·행 버전·문서 버전·분석 실행·시연용 참여자",
    schema: {
      type: "object",
      required: ["state", "versions", "documents", "runs", "actors"],
      properties: {
        state: { type: "object", additionalProperties: true },
        versions: { type: "object", additionalProperties: { type: "integer" } },
        documents: {
          type: "array",
          items: { type: "object", additionalProperties: true },
        },
        runs: {
          type: "array",
          items: { type: "object", additionalProperties: true },
        },
        actors: {
          type: "array",
          items: { type: "object", additionalProperties: true },
        },
      },
    },
  })
  snapshot(@Query("actor") actor?: string) {
    return this.service.snapshot(actor);
  }
  @Post("commands/:command")
  @HttpCode(200)
  @ApiOperation({
    summary: "검증된 업무 명령 실행",
    description:
      "intake / classify / updateHeld / resumeReview / requestDetailedReview / claim / release / submitReply / review / acknowledgeIntake / recordMeeting / startMeeting / saveMeeting / finishMeeting / retry. requestId는 중복 방지 UUID, versions는 snapshot의 대상 행 버전입니다. 접수·제출 입력은 content.text 또는 content.pages[{assetId}] 중 하나입니다.",
  })
  @ApiBody({
    schema: {
      oneOf: Object.entries(commands).map(([name, args]) => {
        const { $schema, ...schema } = z.toJSONSchema(args, {
          unrepresentable: "any",
        });
        return {
          type: "object" as const,
          title: name,
          required: ["actor", "requestId", "versions", "args"],
          additionalProperties: false,
          properties: {
            actor: { type: "string" as const },
            requestId: { type: "string" as const, format: "uuid" },
            versions: {
              type: "object" as const,
              additionalProperties: { type: "integer" as const },
            },
            args: schema as any,
          },
        };
      }),
    },
  })
  command(@Param("command") command: string, @Body() body: unknown) {
    return this.service.command(command, body);
  }
  @Get("letters")
  @ApiOperation({ summary: "원 사연 목록 (상태·검색·페이지 조회)" })
  letters(
    @Query("status") status?: string,
    @Query("q") q?: string,
    @Query("cursor") cursor?: string,
    @Query("limit") limit?: string,
  ) {
    return this.list("letters", status, q, cursor, limit);
  }
  @Get("replies")
  @ApiOperation({ summary: "답장 목록 (상태·검색·페이지 조회)" })
  replies(
    @Query("status") status?: string,
    @Query("q") q?: string,
    @Query("cursor") cursor?: string,
    @Query("limit") limit?: string,
  ) {
    return this.list("replies", status, q, cursor, limit);
  }
  private async list(
    table: "letters" | "replies",
    status?: string,
    q?: string,
    cursor?: string,
    limit = "50",
  ) {
    const size = Number(limit);
    if (!Number.isInteger(size) || size < 1 || size > 100)
      throw new BadRequestException("INVALID_PAGE_LIMIT");
    const rows = (await this.service.store.load())[table]
      .filter(
        (r) =>
          (!status || r.data.status === status) &&
          (!q ||
            [r.id, r.data.code, r.data.region, r.data.text].some(
              (v) => typeof v === "string" && v.includes(q),
            )) &&
          (!cursor || r.id > cursor),
      )
      .sort((a, b) => a.id.localeCompare(b.id));
    const page = rows.slice(0, size);
    return {
      items: page.map((r) => ({
        id: r.id,
        version: r.revision,
        status: r.data.status,
        code: r.data.code,
        region: r.data.region,
        category: r.data.category,
        processing: r.data.processing,
      })),
      nextCursor: rows.length > size ? page.at(-1)!.id : null,
    };
  }
  @Get("runs/:runId")
  @ApiOperation({ summary: "분석 결과와 변경하지 않는 실행 시도 이력 조회" })
  async run(@Param("runId") id: string) {
    const rows = await this.service.store.load(),
      run = rows.runs.find((r) => r.id === id);
    if (!run) throw new NotFoundException("MVP_NOT_FOUND");
    return {
      run: run.data,
      attempts: rows.run_attempts
        .filter((r) => r.data.runId === id)
        .map((r) => r.data),
    };
  }
  @Post("assets")
  @ApiOperation({
    summary:
      "원 사연·답장용 사진 한 장 등록. 여러 장은 순서대로 등록 후 하나의 content로 제출",
  })
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      required: ["file"],
      properties: { file: { type: "string", format: "binary" } },
    },
  })
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: 10485760, files: 1, fields: 0, parts: 1 },
    }),
  )
  async upload(
    @UploadedFile() file: Express.Multer.File,
    @Headers("idempotency-key") intent?: string,
  ) {
    if (!file) throw new BadRequestException("FILE_REQUIRED");
    if (intent && !z.uuid().safeParse(intent).success)
      throw new BadRequestException("INVALID_ASSET_INTENT");
    const image = await this.ai.validateImage(file.buffer);
    return this.service.upload(
      image.original,
      image.info.original.format === "jpeg" ? "image/jpeg" : "image/png",
      file.originalname,
      image.info.original.width * image.info.original.height,
      intent,
    );
  }
}
