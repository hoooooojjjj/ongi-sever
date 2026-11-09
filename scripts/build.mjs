import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const cwd = fileURLToPath(new URL("../", import.meta.url));
for (const workspace of ["@ongi/api", "@ongi/dashboard"]) {
  const result = spawnSync("npm", ["run", "build", "--workspace", workspace], {
    cwd,
    stdio: "inherit",
  });
  if (result.status !== 0) {
    process.exitCode = result.status ?? 1;
    break;
  }
}
