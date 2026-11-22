import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { createReadStream, existsSync } from "node:fs";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
const guideRoot = fileURLToPath(new URL("./.guide/", import.meta.url));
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
