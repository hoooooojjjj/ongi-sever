import { useState } from "react";
/** Only demo drafts/preferences; never passwords, SMS codes, or real identities. */
export function useStoredState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });
  const [error, setError] = useState("");
  function save(next: T) {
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
