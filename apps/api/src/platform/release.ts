import { readFileSync } from "node:fs";
import { resolve } from "node:path";
/** Public build provenance; never contains environment values or credentials. */
export function releaseInfo() {
  try {
    const value = JSON.parse(
      readFileSync(resolve(process.cwd(), "deployment/release.json"), "utf8"),
    );
    return {
      revision: /^[a-f0-9]{40}$/.test(value.revision)
        ? value.revision
        : /^[a-f0-9]{40}$/.test(process.env.RAILWAY_GIT_COMMIT_SHA ?? "")
          ? process.env.RAILWAY_GIT_COMMIT_SHA!
          : "development",
    };
  } catch {
    return {
      revision: /^[a-f0-9]{40}$/.test(process.env.RAILWAY_GIT_COMMIT_SHA ?? "")
        ? process.env.RAILWAY_GIT_COMMIT_SHA!
        : "development",
    };
  }
}
