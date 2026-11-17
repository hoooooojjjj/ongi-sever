import { loadConfig } from "../apps/api/src/platform/config";
import { SupabaseMvpStore } from "../apps/api/src/modules/dashboard/mvp/store";
/** Manual whole-workspace cleanup only. Default is read-only. Never touches ocr_* / analysis_* buckets. */
async function main() {
  const c = loadConfig(),
    store = new SupabaseMvpStore(c.SUPABASE_URL, c.SUPABASE_SERVICE_ROLE_KEY);
  const { data: plan, error } = await store.db.rpc("service_cleanup_preview");
  if (error) throw new Error("MVP_CLEANUP_PREVIEW_FAILED");
  console.log(JSON.stringify(plan));
  if (!process.argv.includes("--execute")) return;
  const confirmation = process.argv
    .find((v) => v.startsWith("--confirm="))
    ?.slice(10);
  if (confirmation !== plan.token || !process.argv.includes("--server-stopped"))
    throw new Error(
      "Stop all API/Worker instances, then supply --server-stopped --confirm=TOKEN",
    );
  const { error: begin } = await store.db.rpc("service_cleanup_begin", {
    p_token: confirmation,
  });
  if (begin) throw new Error("MVP_CLEANUP_PLAN_CHANGED");
  const rows = await store.load(),
    paths = rows.assets.map((r) => r.data.path as string);
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await store.db.storage
      .from(c.MVP_STORAGE_BUCKET)
      .remove(paths.slice(i, i + 100));
    if (error)
      throw new Error("MVP_CLEANUP_STORAGE_FAILED_MAINTENANCE_REMAINS");
  }
  const { error: finish } = await store.db.rpc("service_cleanup_finish");
  if (finish) throw new Error("MVP_CLEANUP_DB_FAILED_MAINTENANCE_REMAINS");
  console.log(JSON.stringify({ status: "cleaned", assets: paths.length }));
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : "MVP_CLEANUP_FAILED");
  process.exitCode = 1;
});
