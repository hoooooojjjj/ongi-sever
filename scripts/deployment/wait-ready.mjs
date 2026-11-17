const [origin, revision] = process.argv.slice(2);
if (!/^https:\/\//.test(origin ?? "") || !/^[a-f0-9]{40}$/.test(revision ?? ""))
  throw new Error("Expected HTTPS API origin and commit SHA");
const until = Date.now() + 300000;
let ready = false;
while (Date.now() < until) {
  try {
    const version = await fetch(origin + "/health/release", {
      signal: AbortSignal.timeout(10000),
      redirect: "error",
    }).then((r) => (r.ok ? r.json() : null));
    if (version?.revision === revision) {
      const response = await fetch(origin + "/health/ready", {
        signal: AbortSignal.timeout(10000),
        redirect: "error",
      });
      if (response.ok) {
        ready = true;
        break;
      }
    }
  } catch {}
  await new Promise((r) => setTimeout(r, 3000));
}
if (!ready) throw new Error("DEPLOYMENT_NOT_READY: frontend was not promoted");
console.log("Expected backend revision is ready");
