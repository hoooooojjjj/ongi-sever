import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
} from "@nestjs/common";
import { Response } from "express";
import { ServiceError } from "./service-error";
@Catch()
export class SafeErrorFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : exception instanceof ServiceError
          ? 503
          : 500;
    let code = "INTERNAL_ERROR";
    if (exception instanceof HttpException) {
      const response = exception.getResponse();
      const message = typeof response === "object" && (response as any).message;
      code =
        typeof message === "string" && /^[A-Z0-9_]+$/.test(message)
          ? message
          : status === 413
            ? "UPLOAD_LIMIT"
            : status === 400
              ? "INVALID_REQUEST"
              : "REQUEST_REJECTED";
    }
    if (exception instanceof ServiceError) code = exception.code;
    res.status(status).json({ statusCode: status, error: code });
  }
}
