/** Explicit opt-in. Server secrets never belong in this switch. */
export function apiMode() {
  if (typeof window === "undefined") return false;
  const requested = new URLSearchParams(window.location.search).get("backend");
  const buildMode = import.meta.env?.VITE_DASHBOARD_MODE;
  try {
    if (requested === "api" || requested === "mock")
      sessionStorage.setItem("ongi.backend", requested);
    return (
      (requested ?? sessionStorage.getItem("ongi.backend") ?? buildMode) ===
      "api"
    );
  } catch {
    return (requested ?? buildMode) === "api";
  }
}
