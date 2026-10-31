import { loadConfig } from "../src/config";
import {
  client,
  SupabaseRepository,
  SupabaseStorage,
  cleanup,
} from "../src/supabase";
(async () => {
  const c = loadConfig();
  const db = client(c);
  const result = await cleanup(
    new SupabaseRepository(db, c),
    new SupabaseStorage(db, c),
  );
  console.log(JSON.stringify(result));
  if (result.failedJobs) process.exitCode = 1;
})().catch(() => {
  console.error("CLEANUP_FAILED");
  process.exitCode = 1;
});
