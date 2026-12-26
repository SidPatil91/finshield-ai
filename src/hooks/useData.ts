import { useEffect, useState } from "react";

export function useData<T>(fn: () => Promise<T>, dep: unknown[]): T | null {
  const [d, s] = useState<T | null>(null);
  useEffect(() => {
    let on = true;
    fn().then((v) => on && s(v));
    return () => { on = false; };
  }, dep);
  return d;
}

export function useCount(v: number): number {
  const [x, setX] = useState(0);
  useEffect(() => {
    let f = 0;
    const t0 = performance.now();
    const from = x;
    const run = (t: number) => {
      const k = Math.min(1, (t - t0) / 650);
      setX(Math.round(from + (v - from) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) f = requestAnimationFrame(run);
    };
    f = requestAnimationFrame(run);
    return () => cancelAnimationFrame(f);
  }, [v]);
  return x;
}
