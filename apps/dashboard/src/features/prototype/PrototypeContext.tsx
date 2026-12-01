import { apiMode } from "./api-mode";
import { createApiPrototypeService } from "./api-service";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";
import { createBrowserMockPrototypeService } from "./mock-service";
import type { PrototypeDataService } from "./service";
import { StorageRecovery } from "./StorageRecovery";
const Context =
  import.meta.hot?.data.prototypeContext ??
  createContext<PrototypeDataService | null>(null);
if (import.meta.hot) import.meta.hot.data.prototypeContext = Context;
export function PrototypeProvider({
  children,
  service,
}: {
  children: ReactNode;
  service?: PrototypeDataService;
}) {
  const [data, setData] = useState<PrototypeDataService | null>(
    () => service ?? (apiMode() ? createApiPrototypeService() : null),
  );
  useEffect(() => {
    if (data) return;
    let active = true;
    void createBrowserMockPrototypeService().then((created) => {
      if (active) setData(created);
    });
    return () => {
      active = false;
    };
  }, [data]);
  return data ? (
    <ReadyPrototypeProvider data={data}>{children}</ReadyPrototypeProvider>
  ) : (
    <p role="status">암호화 자료를 확인하고 있어요…</p>
  );
}
function ReadyPrototypeProvider({
  data,
  children,
}: {
  data: PrototypeDataService;
  children: ReactNode;
}) {
  const storageError = useSyncExternalStore(
    data.subscribe,
    data.recovery.getError,
  );
  useEffect(() => {
    if (storageError) return;
    data.processing.resume();
    return data.processing.start();
  }, [data, storageError]);
  return (
    <Context.Provider value={data}>
      {storageError ? (
        <StorageRecovery data={data} error={storageError} />
      ) : (
        children
      )}
    </Context.Provider>
  );
}
export function usePrototype() {
  const data = useContext(Context) as PrototypeDataService | null;
  if (!data) throw new Error("PrototypeProvider missing");
  return {
    state: useSyncExternalStore(data.subscribe, data.getSnapshot),
    data,
    storageWarning: useSyncExternalStore(
      data.subscribe,
      data.recovery.getWarning,
    ),
    processingError: useSyncExternalStore(
      data.processing.subscribeErrors,
      data.processing.getError,
    ),
  };
}
export function useTask() {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  async function run(
    operation: () => Promise<unknown>,
    success = "처리 결과를 저장했습니다.",
    fail = false,
  ) {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await new Promise((resolve) => setTimeout(resolve, 350));
      if (fail)
        throw new Error(
          "시연용 전송 실패입니다. 파일은 유지됩니다. 다시 시도해 주세요.",
        );
      await operation();
      setMessage(success);
      return true;
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "처리하지 못했습니다. 다시 시도해 주세요.",
      );
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return { busy, error, message, run };
}
