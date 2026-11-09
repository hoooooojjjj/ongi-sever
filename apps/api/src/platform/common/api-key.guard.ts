import { CanActivate, Inject, Injectable } from "@nestjs/common";
import { UnauthorizedException } from "@nestjs/common";
import { createHash, timingSafeEqual } from "node:crypto";
import { Request } from "express";
import { OcrConfig } from "../../modules/ai/ocr/ocr.config";
import { CONFIG } from "./tokens";
export interface AuthRequest extends Request {
  principal: string;
}
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(@Inject(CONFIG) private c: OcrConfig) {}
  canActivate(context: any) {
    const req = context.switchToHttp().getRequest() as AuthRequest;
    const raw = req.headers["x-api-key"];
    const candidate = createHash("sha256")
      .update(typeof raw === "string" ? raw : "")
      .digest();
    let principal = "";
    for (const [id, key] of Object.entries(this.c.keys)) {
      if (timingSafeEqual(candidate, createHash("sha256").update(key).digest()))
        principal = id;
    }
    if (!principal) throw new UnauthorizedException("AUTH_REQUIRED");
    req.principal = principal;
    return true;
  }
}
