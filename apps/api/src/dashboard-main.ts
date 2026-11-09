import { createDashboardDevApp } from "./platform/dashboard-dev-app";
import { listen } from "./platform/http-setup";
async function main() {
  if (process.env.NODE_ENV === "production")
    throw new Error("DEVELOPMENT_ENTRYPOINT_ONLY");
  const { app } = await createDashboardDevApp();
  await listen(app, 3100);
}
main().catch(() => {
  console.error("DASHBOARD_DEV_STARTUP_FAILED: check port 3100");
  process.exitCode = 1;
});
