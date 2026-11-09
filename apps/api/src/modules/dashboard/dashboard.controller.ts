import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import type { DashboardConnection } from "@ongi/contracts";

@ApiTags("대시보드 개발 기반")
@Controller("v1/dashboard")
export class DashboardController {
  @Get("status")
  @ApiOperation({
    summary: "대시보드 연결 확인",
    description:
      "공개된 정적 연결 확인입니다. 직원 로그인·업무 데이터·AI 준비 상태를 의미하지 않습니다.",
  })
  @ApiResponse({
    status: 200,
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["service", "status", "authentication", "businessFeatures"],
      properties: {
        service: { type: "string", enum: ["ongi-dashboard"] },
        status: { type: "string", enum: ["ok"] },
        authentication: { type: "string", enum: ["not_configured"] },
        businessFeatures: { type: "string", enum: ["not_implemented"] },
      },
    },
  })
  status(): DashboardConnection {
    return {
      service: "ongi-dashboard",
      status: "ok",
      authentication: "not_configured",
      businessFeatures: "not_implemented",
    };
  }
}
