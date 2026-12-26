import { useEffect, useState } from "react";

export interface LiveRow {
  id: string;
  type: string;
  amount: number;
  score: number;
}

// Clearly-labelled simulated live feed for the Detect sidebar. Not from alerts.json.
export function useLiveScoring(): LiveRow[] {
  const [live, setLive] = useState<LiveRow[]>([]);
  useEffect(() => {
    let i = 0;
    const t = setInterval(() => {
      i++;
      setLive((l) => [
        {
          id: `SIM-${2000 + i + Math.floor(Math.random() * 90)}`,
          type: Math.random() > 0.5 ? "TRANSFER" : "CASH_OUT",
          amount: Math.round(Math.exp(7 + Math.random() * 5)),
          score: Math.round((0.15 + Math.random() * 0.84) * 100) / 100,
        },
        ...l,
      ].slice(0, 7));
    }, 1300);
    return () => clearInterval(t);
  }, []);
  return live;
}
