import { useState } from "react";
import * as api from "../api";
import type { AuditEntry, CurvePoint, Ledger, Replay } from "../types";
import { useData } from "./useData";

export function useGate(tick: number) {
  const lg = useData<Ledger>(api.getLedger, [tick]);
  const cur = useData<number>(api.getThreshold, [tick]);
  const curve = useData<CurvePoint[]>(api.getCurve, [tick]);
  const [t, setT] = useState(0.8);
  const rp = useData<Replay>(() => api.replayThreshold(t), [t, tick]);
  const log = useData<AuditEntry[]>(api.getAuditLog, [tick]);
  return { lg, cur, curve, t, setT, rp, log };
}
