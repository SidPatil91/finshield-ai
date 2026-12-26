import { useState } from "react";
import * as api from "../api";
import type { DriftResult } from "../types";
import { useData } from "./useData";

export type DriftFeature = "amount" | "frequency" | "alertRate";

export function useDrift() {
  const [f, setF] = useState<DriftFeature>("amount");
  const [split, setSplit] = useState(400);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [tip, setTip] = useState(false);
  const d = useData<DriftResult>(() => api.getDrift(f, split), [f, split]);
  return { f, setF, split, setSplit, checks, setChecks, tip, setTip, d };
}
