import { useCallback, useEffect, useRef } from "react";
import { saveToStorage } from "@/lib/storage";

const DEFAULT_DELAY = 500; // quiet period before a pending write is committed

const useDebouncedStorage = <T>(storage: Storage, key: string, value: T, delay = DEFAULT_DELAY) => {
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pendingRef = useRef<{ value: T } | null>(null);
  const savedValueRef = useRef(value);

  const flush = useCallback(() => {
    clearTimeout(timeoutRef.current);

    const pending = pendingRef.current;
    if (!pending) {
      return;
    }

    pendingRef.current = null;
    savedValueRef.current = pending.value;
    saveToStorage(storage, key, pending.value);
  }, [storage, key]);

  // queue a write, pushing it back on each change until the burst settles
  useEffect(() => {
    clearTimeout(timeoutRef.current);
    pendingRef.current = null;
    if (value === savedValueRef.current) {
      return;
    }

    pendingRef.current = { value };
    timeoutRef.current = setTimeout(flush, delay);
  }, [value, delay, flush]);

  // commit anything still pending before the page or the target key goes away
  useEffect(() => {
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flush);

    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
      flush();
    };
  }, [flush]);
};

export default useDebouncedStorage;
