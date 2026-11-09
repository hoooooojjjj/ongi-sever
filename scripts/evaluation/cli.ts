import "../../apps/api/src/platform/environment";
import {
  mkdir,
  readdir,
  readFile,
  writeFile,
  open,
  unlink,
} from "node:fs/promises";
import { resolve, dirname, join, relative } from "node:path";
import { ServiceError } from "../../apps/api/src/platform/common/service-error";
import {
  manifestSchema,
  loadManifest,
  loadSamples,
  settings,
  execute,
  exists,
  atomicJson,
  State,
  sha,
} from "./core";
import { writeReport, writeReferenceReview } from "./report";
function argumentsFor(args: string[]) {
  const result: Record<string, string | boolean> = {};
  for (let i = 0; i < args.length; i++) {
    const key = args[i];
    if (!key.startsWith("--") || key === "--")
      throw new ServiceError("EVAL_INVALID_ARGUMENT");
    if (result[key] !== undefined)
      throw new ServiceError("EVAL_DUPLICATE_ARGUMENT");
    result[key] =
      args[i + 1] && !args[i + 1].startsWith("--") ? args[++i] : true;
  }
  return result;
}
async function main() {
  const command = process.argv[2],
    args = argumentsFor(process.argv.slice(3));
  const allowed = [
    "--manifest",
    "--images",
    "--count",
    "--repeats",
    "--model",
    "--run",
    "--execute",
    "--confirm-reviewed",
  ];
  if (Object.keys(args).some((k) => !allowed.includes(k)))
    throw new ServiceError("EVAL_UNKNOWN_ARGUMENT");
  const manifestPath = resolve(
    String(args["--manifest"] ?? "evaluation/private/manifest.json"),
  );
  if (command === "init") {
    if (await exists(manifestPath))
      throw new ServiceError("EVAL_MANIFEST_ALREADY_EXISTS");
    const root = dirname(manifestPath),
      images = resolve(String(args["--images"] ?? "fixtures")),
      count = Number(args["--count"] ?? 2),
      model = String(args["--model"] ?? "gemini-3.5-flash-lite");
    const files = (await exists(images)) ? await readdir(images) : [];
    const m = manifestSchema.parse({
      version: 1,
      datasetVersion: "pilot-001",
      imagesDir: relative(root, images),
      model,
      repeats: Number(args["--repeats"] ?? 1),
      expectedSamples: count,
      externalProcessingAllowed: false,
      scope: "handwritten_text",
      samples: Array.from({ length: count }, (_, i) => {
        const id = `page-${i + 1}`,
          matches = files.filter(
            (f) =>
              f.replace(/\.(png|jpe?g)$/i, "") === id &&
              /\.(png|jpe?g)$/i.test(f),
          );
        return {
          id,
          image: matches.length === 1 ? matches[0] : id,
          reference: `references/${id}.txt`,
          referenceReviewed: false,
          notes: "",
        };
      }),
    });
    await mkdir(join(root, "references"), { recursive: true, mode: 0o700 });
    for (const item of m.samples) {
      const p = join(root, item.reference);
      if (!(await exists(p))) await writeFile(p, "", { mode: 0o600 });
    }
    await atomicJson(manifestPath, m);
    console.log(
      JSON.stringify({
        status: "initialized",
        samples: m.samples.length,
        manifest: manifestPath,
        references:
          "Empty placeholders; not ground truth. No external calls made.",
      }),
    );
    return;
  }
  const m = await loadManifest(manifestPath);
  let samples;
  try {
    samples = await loadSamples(manifestPath, m);
  } catch (e) {
    if (command === "plan") {
      console.log(
        JSON.stringify({
          status: "data_not_ready",
          code: e instanceof ServiceError ? e.code : "EVAL_INPUT_INVALID",
          expectedImages: m.expectedSamples,
          model: m.model,
          plannedGeminiCalls: m.samples.length * m.repeats * 2,
          plannedClovaCalls: m.samples.length,
          noExternalCalls: true,
        }),
      );
      process.exitCode = 1;
      return;
    }
    throw e;
  }
  if (command === "approve") {
    if (args["--confirm-reviewed"] !== true)
      throw new ServiceError("EVAL_REFERENCE_CONFIRMATION_REQUIRED");
    if (
      samples.some(
        (s) => !s.reference.trim() || s.reference.includes("[판독불가]"),
      )
    )
      throw new ServiceError("EVAL_REFERENCE_UNRESOLVED");
    for (const entry of m.samples) {
      const sample = samples.find((s) => s.id === entry.id)!;
      entry.referenceReviewed = true;
      entry.referenceSha256 = sha(sample.reference);
    }
    await atomicJson(manifestPath, m);
    console.log(
      JSON.stringify({
        status: "references_marked_reviewed",
        samples: samples.length,
        noExternalCalls: true,
      }),
    );
    return;
  }

  if (command === "plan") {
    console.log(
      JSON.stringify(
        {
          status: "planned",
          model: m.model,
          samples: samples.length,
          repeats: m.repeats,
          plannedGeminiCalls: samples.length * m.repeats * 2,
          plannedClovaCalls: samples.length,
          externalProcessingAllowed: m.externalProcessingAllowed,
          reviewedReferences: samples.filter(
            (s) => s.referenceReviewed && s.reference.trim(),
          ).length,
          geminiKeyConfigured: Boolean(
            process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY,
          ),
          noExternalCalls: true,
        },
        null,
        2,
      ),
    );
    return;
  }
  if (command === "references") {
    const output = join(dirname(manifestPath), "references-review.html");
    await writeReferenceReview(output, m, samples);
    console.log(
      JSON.stringify({
        status: "reference_review_created",
        path: output,
        noExternalCalls: true,
      }),
    );
    return;
  }
  const run = String(args["--run"] ?? "pilot-001");
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(run))
    throw new ServiceError("EVAL_INVALID_RUN_ID");
  const dir = join(dirname(manifestPath), "runs", run),
    statePath = join(dir, "state.json");
  if (command === "score") {
    const state: State = JSON.parse(await readFile(statePath, "utf8"));
    const report = await writeReport(dir, m, samples, state);
    console.log(
      JSON.stringify({
        status: "scored",
        runComplete: report.runComplete,
        report: join(dir, "summary.md"),
        manualReview: join(dir, "review.html"),
      }),
    );
    return;
  }
  if (command !== "run") throw new ServiceError("EVAL_COMMAND_REQUIRED");
  if (args["--execute"] !== true)
    throw new ServiceError("EVAL_RUN_REQUIRES_EXECUTE");
  const s = settings(process.env);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const lock = join(dir, "run.lock");
  let handle;
  try {
    handle = await open(lock, "wx", 0o600);
    await handle.writeFile(
      JSON.stringify({ pid: process.pid, createdAt: new Date().toISOString() }),
    );
  } catch {
    throw new ServiceError("EVAL_RUN_LOCKED");
  }
  try {
    const state = await execute(m, samples, s, statePath, (event) =>
      console.log(JSON.stringify(event)),
    );
    if (samples.every((x) => x.referenceReviewed && x.reference.trim())) {
      await writeReport(dir, m, samples, state);
      console.log(
        JSON.stringify({
          status: "completed",
          report: join(dir, "summary.md"),
        }),
      );
    } else
      console.log(
        JSON.stringify({
          status: "transcription_completed_scoring_pending",
          reason:
            "Human-reviewed references required; run npm run eval:score after reviewing them.",
          state: statePath,
        }),
      );
    if (
      Object.values(state.rows).some((r) => r.status !== "ok") ||
      Object.values(state.baselines).some((b) => b.status !== "ok")
    )
      process.exitCode = 1;
  } finally {
    await handle.close();
    await unlink(lock);
  }
}
main().catch((e) => {
  console.error(
    JSON.stringify({
      status: "error",
      code: e instanceof ServiceError ? e.code : "EVAL_FAILED_CHECK_INPUTS",
    }),
  );
  process.exitCode = 1;
});
