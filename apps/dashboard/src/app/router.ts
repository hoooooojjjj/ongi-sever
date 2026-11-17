import { useEffect, useState } from "react";
import type { Role } from "../features/prototype/model";
export const roleEntries: Record<Role, string> = {
  staff: "/dashboard/",
  volunteer: "/dashboard/upload/",
  postman: "/dashboard/postman/",
};
export function readRoute(pathname: string, hash: string) {
  const fallback = pathname.replace(/\/$/, "").endsWith("/upload")
    ? "volunteer/home"
    : pathname.replace(/\/$/, "").endsWith("/postman")
      ? "postman/home"
      : "staff/letters/all";
  return (hash.replace(/^#\/?/, "") || fallback)
    .replace(/^upload(?=\/|$)/, "volunteer")
    .split("/")
    .map((x) => {
      try {
        return decodeURIComponent(x);
      } catch {
        return "";
      }
    });
}
export function enterRole(role: Role) {
  window.history.pushState(null, "", roleEntries[role]);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo(0, 0);
}
export function navigate(path: string) {
  const role: Role = path.startsWith("volunteer/")
    ? "volunteer"
    : path.startsWith("postman/")
      ? "postman"
      : "staff";
  window.history.pushState(null, "", roleEntries[role] + "#/" + path);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo(0, 0);
}
export function useRoute() {
  const read = () => window.location.pathname + window.location.hash;
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const fn = () => setRoute(read());
    window.addEventListener("hashchange", fn);
    window.addEventListener("popstate", fn);
    return () => {
      window.removeEventListener("hashchange", fn);
      window.removeEventListener("popstate", fn);
    };
  }, []);
  const split = route.indexOf("#");
  return readRoute(
    split < 0 ? route : route.slice(0, split),
    split < 0 ? "" : route.slice(split),
  );
}
