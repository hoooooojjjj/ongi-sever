import { createMockRepository } from "./repository";
import type { StorageAdapter } from "./repository";
import { createMockProcessingService } from "./mock-processing-service";
import type { ProcessingClock } from "./mock-processing-service";
import { createPrototypeDataService } from "./data-service";
import type { PrototypeDataService } from "./service";

/** Default composition only. An API/cache adapter can implement the same port. */
export function createMockPrototypeService(
  options: {
    storage?: StorageAdapter;
    clock?: ProcessingClock;
  } = {},
): PrototypeDataService {
  // Keep access lazy: denied localStorage must reach the recovery guard.
  const repository = createMockRepository(
    options.storage ?? {
      getItem: (key) => window.localStorage.getItem(key),
      setItem: (key, value) => window.localStorage.setItem(key, value),
    },
  );
  const processing = createMockProcessingService(repository, options.clock);
  return createPrototypeDataService(repository, processing);
}

/** Browser startup waits for encrypted state; injected unit-test adapters remain synchronous. */
let browserStartup: Promise<PrototypeDataService> | undefined;
export function createBrowserMockPrototypeService(): Promise<PrototypeDataService> {
  return (browserStartup ??= startBrowserService().finally(() => {
    browserStartup = undefined;
  }));
}
async function startBrowserService(): Promise<PrototypeDataService> {
  const { createEncryptedBrowserStorage } = await import("./browser-storage");
  try {
    const storage = await createEncryptedBrowserStorage();
    const repository = createMockRepository(storage);
    await storage?.flush?.();
    return createPrototypeDataService(
      repository,
      createMockProcessingService(repository),
    );
  } catch (error) {
    // Recovery blocks edits and keeps unreadable or unmigrated materials intact.
    const blocked = createMockPrototypeService({
      storage: {
        getItem: () => {
          throw new Error("ENCRYPTED_STORAGE_UNAVAILABLE");
        },
        setItem: () => {
          throw new Error("ENCRYPTED_STORAGE_UNAVAILABLE");
        },
      },
    });
    return {
      ...blocked,
      recovery: {
        getError: () =>
          error instanceof Error ? error.message : blocked.recovery.getError(),
        getWarning: blocked.recovery.getWarning,
        refresh: async () => {
          window.location.reload();
        },
      },
      demo: {
        ...blocked.demo,
        reset: async () => {
          const { resetEncryptedBrowserState } =
            await import("./browser-storage");
          const { initialState } = await import("./fixtures");
          await resetEncryptedBrowserState(JSON.stringify(initialState()));
          window.location.reload();
        },
      },
    };
  }
}
