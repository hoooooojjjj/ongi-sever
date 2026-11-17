import { readFileSync, existsSync } from "node:fs";
const json = (p) => JSON.parse(readFileSync(p, "utf8"));
const v = json("vercel.json"),
  r = json("railway.json"),
  contract = json("deployment/env-contract.json"),
  guide = readFileSync("docs/DEPLOYMENT_ENV.md", "utf8");
const serverExample = readFileSync(".env.example", "utf8"),
  browserExample = readFileSync("apps/dashboard/.env.example", "utf8");
for (const [group, example] of [
  [contract.public, browserExample],
  [contract.server, serverExample],
])
  for (const key of Object.keys(group)) {
    if (
      !example
        .split("\n")
        .some((line) => line.replace(/^#\s*/, "").startsWith(key + "="))
    )
      throw new Error("Missing env example: " + key);
    if (!guide.includes("`" + key + "`"))
      throw new Error("Missing env documentation: " + key);
  }
if (
  v.outputDirectory !== "apps/dashboard/dist" ||
  v.rewrites.some((x) => x.source.includes("v1"))
)
  throw new Error("Invalid frontend route/output configuration");
if (
  r.build.dockerfilePath !== "Dockerfile.api" ||
  r.deploy.numReplicas !== 1 ||
  r.deploy.sleepApplication !== false ||
  r.deploy.healthcheckPath !== "/health/ready"
)
  throw new Error("Invalid backend configuration");
for (const file of [
  "Dockerfile.api",
  ".railwayignore",
  "deployment/release.json",
])
  if (!existsSync(file)) throw new Error("Missing deployment file " + file);
console.log("Deployment configuration and environment documentation match");
