import { useEffect, useState } from "react";
import * as api from "../api";
import type { Alert, Ledger } from "../types";
import { useData } from "./useData";

export interface LiveRow { id: string; type: string; amount: number; score: number }

export function useQueue(tick: number) {
  const al = useData<Alert[]>(api.getAlerts, [tick]);
  const lg = useData<Ledger>(api.getLedger, [tick]);
  const th = useData<number>(api.getThreshold, [tick]);
  const sc = useData<number[]>(api.getScores, []);
  const [bandF, setBandF] = useState("All");
  const [live, setLive] = useState<LiveRow[]>([]);
  useEffect(() => { let i = 0; const t = setInterval(() => { i++; setLive((l) => [{ id: `TX-${2000 + i + Math.floor(Math.random() * 90)}`, type: Math.random() > 0.5 ? "TRANSFER" : "CASH_OUT", amount: Math.round(Math.exp(7 + Math.random() * 5)), score: Math.round((0.15 + Math.random() * 0.84) * 100) / 100 }, ...l].slice(0, 7)); }, 1300); return () => clearInterval(t); }, []);
  return { al, lg, th, sc, bandF, setBandF, live };
}
