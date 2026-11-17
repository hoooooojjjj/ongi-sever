import { useState } from "react";
/** Only demo drafts/preferences; never passwords, SMS codes, or real identities. */
export function useStoredState<T>(key: string, initial: T, persist = true) {
  const [value, setValue] = useState<T>(() => {
    if (!persist) return initial;
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });
  const [error, setError] = useState("");
  function save(next: T) {
    if (!persist) {
      setValue(next);
      setError("");
      return;
    }
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setValue(next);
      setError("");
    } catch {
      setError(
        "초안을 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.",
      );
    }
  }
  return [value, save, error] as const;
}
