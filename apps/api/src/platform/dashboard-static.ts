import type { INestApplication } from "@nestjs/common";
import { existsSync } from "node:fs";
import { extname, resolve } from "node:path";
import {
  static as staticFiles,
  Request,
  Response,
  NextFunction,
} from "express";
export function serveDashboard(
  app: INestApplication,
  directory = resolve(__dirname, "../../../dashboard/dist"),
) {
  const index = resolve(directory, "index.html");
  if (!existsSync(index)) return;
  app.use(
    "/dashboard",
    staticFiles(directory, { index: "index.html", dotfiles: "deny" }),
  );
  app.use("/dashboard", (req: Request, res: Response, next: NextFunction) => {
    if (
      (req.method === "GET" || req.method === "HEAD") &&
      req.accepts("html") &&
      !extname(req.path)
    ) {
      res.sendFile(index);
    } else next();
  });
}
