// Only this entrypoint may be imported by the dashboard server.
export { AiModule } from "./ai.module";
export type { AiOverrides } from "./ai.module";
export { AiGateway } from "./ai.gateway";
export {
  STANDARD_LETTER_CATEGORIES,
  normalizeLetterCategories,
  normalizeSingleLetterCategory,
} from "./letter-categories";
export type { StandardLetterCategory } from "./letter-categories";

export type { AiDocumentSnapshot } from "./ai.gateway";
