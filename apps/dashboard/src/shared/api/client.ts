import { apiUrl } from "./url";
import type { ApiError, DashboardConnection } from "@ongi/contracts";
export async function getDashboardConnection(
  signal?: AbortSignal,
): Promise<DashboardConnection> {
  const response = await fetch(apiUrl("/v1/dashboard/status"), {
    signal,
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ApiError | null;
    throw new Error(body?.error ?? "DASHBOARD_CONNECTION_FAILED");
  }
  const body: unknown = await response.json();
  if (
    typeof body !== "object" ||
    body === null ||
    !("service" in body) ||
    body.service !== "ongi-dashboard" ||
    !("status" in body) ||
    body.status !== "ok" ||
    !("authentication" in body) ||
    body.authentication !== "not_configured" ||
    !("businessFeatures" in body) ||
    body.businessFeatures !== "not_implemented"
  )
    throw new Error("INVALID_DASHBOARD_RESPONSE");
  return body as DashboardConnection;
}
