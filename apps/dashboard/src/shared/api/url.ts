/** Public server origin only. An empty origin preserves the local same-origin proxy. */
export function apiUrl(
  path: string,
  origin = import.meta.env?.VITE_API_BASE_URL ?? "",
) {
  if (!path.startsWith("/v1/")) throw new Error("INVALID_API_PATH");
  if (!origin) return path;
  const url = new URL(origin);
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.origin !== origin
  )
    throw new Error("INVALID_API_ORIGIN");
  return origin + path;
}
