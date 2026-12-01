import { useEffect, useRef, useState } from "react";
import {
  supportsEncryptedStorage,
  type EncryptedStore,
} from "./encryptedStore";

/** No photo-bearing localStorage writes. Legacy deletion requires verified encrypted storage. */
export function useEncryptedDraft<T extends object>(
  store: EncryptedStore<T>,
  legacyKey: string,
  initial: T,
) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const writable = useRef(false);
  const initialRef = useRef(initial);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const restored = await store.read();
        if (!active) return;
        const raw = localStorage.getItem(legacyKey);
        let legacy: T | null = null;
        if (raw) {
          legacy = JSON.parse(raw);
          if (!legacy || typeof legacy !== "object" || Array.isArray(legacy))
            throw new Error(
              "이전 초안 형식을 확인하지 못했습니다. 기존 자료는 변경하지 않았습니다.",
            );
          if (!supportsEncryptedStorage())
            throw new Error(
              "이전 초안을 안전하게 옮기려면 HTTPS 주소로 접속해 주세요. 기존 자료는 유지됩니다.",
            );
          if (restored) {
            const compatible = (a: unknown, b: unknown): boolean => {
              if (JSON.stringify(a) === JSON.stringify(b)) return true;
              if (
                !a ||
                !b ||
                typeof a !== "object" ||
                typeof b !== "object" ||
                Array.isArray(a) ||
                Array.isArray(b)
              )
                return false;
              return Object.keys(a).every(
                (key) =>
                  !(key in b) ||
                  compatible(
                    (a as Record<string, unknown>)[key],
                    (b as Record<string, unknown>)[key],
                  ),
              );
            };
            if (!compatible(restored, legacy))
              throw new Error(
                "서로 다른 이전 초안이 있어 자동으로 덮어쓰지 않았습니다. 기존 자료를 확인해 주세요.",
              );
            legacy = { ...restored, ...legacy };
          }
          if (
            !(await store.write(legacy)) ||
            JSON.stringify(await store.read()) !== JSON.stringify(legacy)
          )
            throw new Error("이전 초안 보관을 확인하지 못했습니다.");
          if (localStorage.getItem(legacyKey) !== raw)
            throw new Error(
              "다른 탭에서 초안이 변경됐습니다. 다시 열어 주세요.",
            );
          localStorage.removeItem(legacyKey);
        }
        if (!active) return;
        setValue({ ...initialRef.current, ...(restored ?? legacy ?? {}) });
        writable.current = true;
        if (!supportsEncryptedStorage())
          setError(
            "현재 사진은 메모리에만 보관돼요. 새로고침하면 사라지므로 HTTPS 환경을 이용해 주세요.",
          );
      } catch (e) {
        if (active) setBlocked(true);
        if (active)
          setError(
            e instanceof Error ? e.message : "초안을 복원하지 못했습니다.",
          );
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [store, legacyKey]);
  function save(next: T) {
    if (!writable.current) {
      setError(
        "초안 복원을 먼저 완료해 주세요. 기존 자료를 덮어쓰지 않았습니다.",
      );
      return;
    }
    setValue(next);
    void store
      .write(next)
      .then((persisted) => {
        if (!persisted)
          setError("사진은 메모리에만 보관돼요. 새로고침하면 사라집니다.");
        else setError("");
      })
      .catch((e) =>
        setError(e instanceof Error ? e.message : "초안 저장에 실패했습니다."),
      );
  }
  return [value, save, error, ready, blocked] as const;
}
