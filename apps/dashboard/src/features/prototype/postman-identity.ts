import { createId } from "../../shared/id";
import { demoPostmen } from "./fixtures";

const storageKey = "ongi.postman.anonymous-id.v1";
const anonymousPostmanPattern =
  /^anonymous-postman:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let memoryId = "";

export function isAnonymousPostmanId(value: string): boolean {
  return anonymousPostmanPattern.test(value);
}

export function postmanLabel(value?: string): string {
  return value && (isAnonymousPostmanId(value) || demoPostmen.includes(value))
    ? "익명 우체부"
    : value || "";
}

/** A browser keeps its own anonymous owner for claims, drafts and revisions. */
export function browserPostmanId(
  previous = "",
  storage: Pick<Storage, "getItem" | "setItem"> = localStorage,
): string {
  // Keep existing demo claims available in the browser that made them.
  if (demoPostmen.includes(previous) || isAnonymousPostmanId(previous))
    return previous;
  try {
    const stored = storage.getItem(storageKey);
    if (stored && isAnonymousPostmanId(stored)) return stored;
    const id = `anonymous-postman:${createId()}`;
    storage.setItem(storageKey, id);
    return id;
  } catch {
    // Storage warnings are handled by the existing dashboard storage flow.
  }
  if (!memoryId) memoryId = `anonymous-postman:${createId()}`;
  return memoryId;
}
