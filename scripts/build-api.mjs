import { rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
rmSync(new URL("../apps/api/dist/", import.meta.url), {
  recursive: true,
  force: true,
});
const result = spawnSync(
  process.execPath,
  [
    fileURLToPath(
      new URL("../node_modules/typescript/bin/tsc", import.meta.url),
    ),
    "-p",
    "apps/api/tsconfig.json",
  ],
  { cwd: root, stdio: "inherit" },
);
process.exitCode = result.status ?? 1;
