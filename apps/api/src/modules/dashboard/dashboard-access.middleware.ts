import type { Request, Response, NextFunction } from "express";

/** Fail closed before routing: new controllers cannot accidentally expose staff data. */
export function dashboardAccess(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const path = req.path.toLowerCase().replace(/\/+$/, "");
  if (!/^\/v1\/dashboard(?:\/|$)/.test(path)) return next();
  if (
    (req.method === "GET" || req.method === "HEAD") &&
    path === "/v1/dashboard/status"
  )
    return next();
  res
    .status(503)
    .json({ statusCode: 503, error: "DASHBOARD_AUTH_NOT_CONFIGURED" });
}
