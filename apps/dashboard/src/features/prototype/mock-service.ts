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
