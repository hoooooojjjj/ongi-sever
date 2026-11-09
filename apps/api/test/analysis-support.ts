import { PGlite } from "@electric-sql/pglite";
import { PgRepo } from "./support";
import {
  AnalysisJob,
  AnalysisKind,
  AnalysisMode,
  AnalysisRepository,
  AnalysisResult,
  AnalysisTask,
  Analyzer,
  AnalyzerSpec,
  InputRef,
} from "../src/modules/ai/analysis/analysis.types";
export class PgAnalysisRepo implements AnalysisRepository {
  private readonly raw: PgRepo;
  constructor(private readonly db: PGlite) {
    this.raw = new PgRepo(db);
  }
  async ready() {
    await this.db.query("select job_id from analysis_tasks limit 1");
  }
  reserve(
    principal: string,
    mode: AnalysisMode,
    hash: string,
    inputs: InputRef[],
    tasks: { kind: AnalysisKind; spec: AnalyzerSpec | null }[],
  ) {
    return this.raw.rpc<{ id: string; reused: boolean; errorCode?: string }>(
      "analysis_reserve",
      [principal, mode, hash, inputs, tasks],
    );
  }
  async get(id: string, principal?: string) {
    return (
      (
        await this.db.query<AnalysisJob>(
          "select * from analysis_jobs where id=$1" +
            (principal ? " and principal=$2" : ""),
          principal ? [id, principal] : [id],
        )
      ).rows[0] ?? null
    );
  }
  async tasks(id: string) {
    return (
      await this.db.query<AnalysisTask>(
        "select * from analysis_tasks where job_id=$1 order by kind",
        [id],
      )
    ).rows;
  }
  async claim(limit: number, lease: number, max: number) {
    return (
      await this.db.query<AnalysisTask>(
        "select * from analysis_claim($1,$2,$3)",
        [limit, lease, max],
      )
    ).rows;
  }
  renew(task: AnalysisTask, lease: number) {
    return this.raw.rpc<boolean>("analysis_renew", [
      task.job_id,
      task.kind,
      task.lease_token,
      lease,
    ]);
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
    return this.raw.rpc<boolean>("analysis_save", [
      task.job_id,
      task.kind,
      task.lease_token,
      status,
      result,
      code,
      retry,
      delay,
      max,
    ]);
  }
}
export const definition = (version = "test-guide-v1") => ({
  analyzerVersion: "test-analyzer-v1",
  guidelineVersion: version,
  promptVersion: "test-prompt-v1",
  model: null,
  clauses: [
    {
      id: "test-clause",
      text: "Synthetic test policy, not an Ongi operating guideline.",
    },
  ],
});
export const analyzer = (
  analyze: Analyzer["analyze"],
  version?: string,
): Analyzer => ({ definition: definition(version), analyze });
