import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import {
  createReadStream,
  existsSync,
  readdirSync,
  readFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
const guideRoot = fileURLToPath(new URL("./.guide/", import.meta.url));
const modelRoot = resolve(
  createRequire(import.meta.url).resolve("scanic-ml/package.json"),
  "../dist",
);
const modelFiles = readdirSync(modelRoot);
export default defineConfig(({ mode }) => {
  const env = loadEnv(
    mode,
    fileURLToPath(new URL("./", import.meta.url)),
    "VITE_",
  );
  const base = env.VITE_APP_BASE_PATH ?? "/dashboard/";
  if (!["/", "/dashboard/"].includes(base))
    throw new Error("VITE_APP_BASE_PATH must be / or /dashboard/");
  return {
    plugins: [
      react(),
      {
        name: "ongi-camera-model-assets",
        generateBundle() {
          for (const file of modelFiles)
            this.emitFile({
              type: "asset",
              fileName: `assets/camera-ml/${file}`,
              source: readFileSync(resolve(modelRoot, file)),
            });
        },
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const path = (req.url ?? "").split("?")[0];
            const marker = "/assets/camera-ml/";
            if (!path.includes(marker)) return next();
            const file = path.slice(path.indexOf(marker) + marker.length);
            if (!modelFiles.includes(file)) {
              res.statusCode = 404;
              res.end();
              return;
            }
            res.setHeader(
              "Content-Type",
              file.endsWith(".wasm")
                ? "application/wasm"
                : file.endsWith(".mjs")
                  ? "text/javascript"
                  : "application/octet-stream",
            );
            createReadStream(resolve(modelRoot, file)).pipe(res);
          });
        },
      },
      {
        name: "ongi-local-guide",
        configureServer(server) {
          // Short development entrances; deployed server routes stay under /dashboard.
          server.middlewares.use((req, res, next) => {
            const pathname = (req.url ?? "").split("?")[0];
            if (
              ["/upload", "/upload/", "/postman", "/postman/"].includes(
                pathname,
              )
            ) {
              res.statusCode = 302;
              res.setHeader(
                "Location",
                "/dashboard" + pathname.replace(/\/$/, "") + "/",
              );
              res.end();
              return;
            }
            next();
          });
          server.middlewares.use("/dashboard/guide", (req, res, next) => {
            let path: string;
            try {
              path = resolve(
                guideRoot,
                "." + decodeURIComponent((req.url ?? "/").split("?")[0]),
              );
            } catch {
              return next();
            }
            if (
              !path.startsWith(
                guideRoot.endsWith(sep) ? guideRoot : guideRoot + sep,
              ) ||
              !path.endsWith(".html") ||
              !existsSync(path)
            )
              return next();
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            createReadStream(path).pipe(res);
          });
        },
      },
    ],
    worker: { format: "es" },
    base,
    publicDir: false,
    // envDir stays here. Root .env is server-only, and envPrefix cannot expose it.
    server: {
      allowedHosts: [".trycloudflare.com"],
      proxy: {
        "/v1/dashboard": {
          target: process.env.DASHBOARD_API_TARGET ?? "http://127.0.0.1:3100",
        },
      },
    },
  };
});
