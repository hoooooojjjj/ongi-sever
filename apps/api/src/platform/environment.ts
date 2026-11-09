import { config } from "dotenv";
import { resolve } from "node:path";
// Both src/platform and dist/platform resolve the repository-root .env.
// Process environment wins; never read server secrets from the Vite directory.
config({ path: resolve(__dirname, "../../../../.env"), quiet: true });
