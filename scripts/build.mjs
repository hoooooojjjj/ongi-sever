import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const cwd = fileURLToPath(new URL("../", import.meta.url));
const npmCli = process.env.npm_execpath;
for (const workspace of ["@ongi/api", "@ongi/dashboard"]) {
  const args = ["run", "build", "--workspace", workspace];
  const result = spawnSync(
    npmCli ? process.execPath : "npm",
    npmCli ? [npmCli, ...args] : args,
    { cwd, stdio: "inherit" },
  );
  if (result.status !== 0) {
    if (result.error) console.error(result.error);
    process.exitCode = result.status ?? 1;
    break;
  }
}
