import { SupabaseClient } from "@supabase/supabase-js";
import { ServiceError } from "../../../platform/common/service-error";
import {
  AnalysisJob,
  AnalysisKind,
  AnalysisMode,
  AnalysisRepository,
  AnalysisResult,
  AnalysisTask,
  AnalyzerSpec,
  InputRef,
} from "./analysis.types";
export class SupabaseAnalysisRepository implements AnalysisRepository {
  constructor(private readonly db: SupabaseClient) {}
  private async rpc<T>(
    name: string,
    args: Record<string, unknown>,
  ): Promise<T> {
    const { data, error } = await this.db.rpc(name, args);
    if (error) throw new ServiceError("ANALYSIS_DB_UNAVAILABLE", true);
    return data as T;
  }
  async ready() {
    const { error } = await this.db
      .from("analysis_tasks")
      .select("job_id")
      .limit(1);
    if (error) throw new ServiceError("ANALYSIS_DB_UNAVAILABLE", true);
  }
  reserve(
    principal: string,
    mode: AnalysisMode,
    hash: string,
    inputs: InputRef[],
    tasks: { kind: AnalysisKind; spec: AnalyzerSpec | null }[],
  ) {
    return this.rpc<{ id: string; reused: boolean; errorCode?: string }>(
      "analysis_reserve",
      {
        p_principal: principal,
        p_mode: mode,
        p_hash: hash,
        p_inputs: inputs,
        p_tasks: tasks,
      },
    );
  }
  async get(id: string, principal?: string): Promise<AnalysisJob | null> {
    let q = this.db.from("analysis_jobs").select("*").eq("id", id);
    if (principal) q = q.eq("principal", principal);
    const { data, error } = await q.maybeSingle();
    if (error) throw new ServiceError("ANALYSIS_DB_UNAVAILABLE", true);
    return data;
  }
  async tasks(id: string): Promise<AnalysisTask[]> {
    const { data, error } = await this.db
      .from("analysis_tasks")
      .select("*")
      .eq("job_id", id)
      .order("kind");
    if (error) throw new ServiceError("ANALYSIS_DB_UNAVAILABLE", true);
    return data;
  }
  claim(limit: number, leaseSeconds: number, maxAttempts: number) {
    return this.rpc<AnalysisTask[]>("analysis_claim", {
      p_limit: limit,
      p_lease: leaseSeconds,
      p_max: maxAttempts,
    });
  }
  renew(task: AnalysisTask, leaseSeconds: number) {
    return this.rpc<boolean>("analysis_renew", {
      p_job: task.job_id,
      p_kind: task.kind,
      p_token: task.lease_token,
      p_lease: leaseSeconds,
    });
  }
  save(
    task: AnalysisTask,
    status: "completed" | "failed" | "blocked",
    result: AnalysisResult | null,
    code: string | null,
    retry: boolean,
    delay: number,
    max: number,
  ) {
    return this.rpc<boolean>("analysis_save", {
      p_job: task.job_id,
      p_kind: task.kind,
      p_token: task.lease_token,
      p_status: status,
      p_result: result,
      p_code: code,
      p_retry: retry,
      p_delay: delay,
      p_max: max,
    });
  }
}
