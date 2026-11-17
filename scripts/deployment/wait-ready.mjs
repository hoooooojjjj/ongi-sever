const [origin] = process.argv.slice(2);
if (!/^https:\/\//.test(origin ?? ""))
  throw new Error("Expected HTTPS API origin");
const until = Date.now() + 300000;
let release;
while (Date.now() < until) {
  try {
    release = await fetch(origin + "/health/release", {
      signal: AbortSignal.timeout(10000),
      redirect: "error",
    }).then((r) => (r.ok ? r.json() : null));
    const response = await fetch(origin + "/health/ready", {
      signal: AbortSignal.timeout(10000),
      redirect: "error",
    });
    if (release?.revision && response.ok) {
      console.log(`API is ready at revision ${release.revision}`);
      process.exit(0);
    }
  } catch {}
  await new Promise((r) => setTimeout(r, 3000));
}
throw new Error("DEPLOYMENT_NOT_READY: Railway API did not become ready");
