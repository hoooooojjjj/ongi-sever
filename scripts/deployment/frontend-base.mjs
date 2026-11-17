import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
const response = await fetch(process.env.API_URL + "/health/release", {
  signal: AbortSignal.timeout(10000),
  redirect: "error",
});
if (!response.ok) throw new Error("BACKEND_VERSION_UNAVAILABLE");
const { revision } = await response.json();
if (!/^[a-f0-9]{40}$/.test(revision ?? ""))
  throw new Error("Run a full deployment first");
execFileSync("git", ["merge-base", "--is-ancestor", revision, "HEAD"]);
const files = execFileSync("git", ["diff", "--name-only", revision, "HEAD"], {
  encoding: "utf8",
})
  .trim()
  .split("\n")
  .filter(Boolean);
if (
  files.some(
    (p) =>
      !p.startsWith("apps/dashboard/") &&
      !p.startsWith("docs/") &&
      !["README.md", "vercel.json"].includes(p),
  )
)
  throw new Error("Backend/shared changes detected; select full deployment");
appendFileSync(
  process.env.GITHUB_ENV,
  `EXPECTED_BACKEND_REVISION=${revision}\n`,
);
console.log("Frontend-only deployment compatible with running backend");
