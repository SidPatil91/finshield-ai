import { useCallback, useEffect, useRef, useState } from "react";

export type Resource<T> =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: T };

// Async data with explicit loading, error and ready states plus a retry trigger.
export function useResource<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<Resource<T>>({ status: "loading" });
  const [nonce, setNonce] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    let on = true;
    setState({ status: "loading" });
    loadRef.current().then(
      (data) => {
        if (on) setState({ status: "ready", data });
      },
      (err: unknown) => {
        if (!on) return;
        const message = err instanceof Error && err.message
          ? err.message
          : "Unexpected error while loading data.";
        setState({ status: "error", message });
      },
    );
    return () => {
      on = false;
    };
    // Dependencies are supplied by the caller; nonce drives retries.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { state, reload };
}
