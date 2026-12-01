import { useEffect, useState } from "react";
import { apiUrl } from "../api/url";

export function useCaptureLimits(enabled: boolean) {
  const [limits, setLimits] = useState({
    maxPages: 10,
    maxFileBytes: 10485760,
  });
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void fetch(apiUrl("/v1/dashboard/mvp/config"), {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        if (
          Number.isInteger(data.maxPages) &&
          data.maxPages > 0 &&
          Number.isInteger(data.maxFileBytes) &&
          data.maxFileBytes > 0
        )
          setLimits({
            maxPages: Math.min(10, data.maxPages),
            maxFileBytes: data.maxFileBytes,
          });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [enabled]);
  return limits;
}
