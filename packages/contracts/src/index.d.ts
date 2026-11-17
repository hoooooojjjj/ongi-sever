export type {
  paths as ApiPaths,
  components as ApiComponents,
} from "./generated/api";
import type { paths } from "./generated/api";
export type DashboardConnection =
  paths["/v1/dashboard/status"]["get"]["responses"][200]["content"]["application/json"];
export interface ApiError {
  statusCode: number;
  error: string;
}

export type * from "./mvp";
