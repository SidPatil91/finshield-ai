import { useEffect, useMemo, useState } from "react";
import * as api from "../api";
import type { Alert, MetricsResponse, TxType } from "../types";
import { summarizeModel, type ModelSummary } from "./useOverview";
import { useResource } from "./useResource";

export type TypeFilter = "All" | TxType;
export type StatusFilter = "All" | "New" | "Reviewed";

export interface DetectRules {
  scoreFloor: number;
  minAmount: number;
  highBandOnly: boolean;
  keepReviewed: boolean;
}

export interface DetectFilters {
  query: string;
  type: TypeFilter;
  status: StatusFilter;
  hourMin: number | null;
  hourMax: number | null;
  riskMin: number | null;
  riskMax: number | null;
  alertsOnly: boolean;
}

export const DEFAULT_RULES: DetectRules = {
  scoreFloor: 0.5,
  minAmount: 0,
  highBandOnly: false,
  keepReviewed: true,
};

export const DEFAULT_FILTERS: DetectFilters = {
  query: "",
  type: "All",
  status: "All",
  hourMin: null,
  hourMax: null,
  riskMin: null,
  riskMax: null,
  alertsOnly: false,
};

export interface AccountPair {
  orig: string;
  dest: string;
}

interface DetectRaw {
  alerts: Alert[];
  threshold: number;
  metrics: MetricsResponse;
}

export interface ScoreBin {
  b: string;
  n: number;
  hot: boolean;
}

function csvCell(value: string | number): string {
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildCsv(rows: Alert[], accounts: Record<string, AccountPair>, threshold: number): string {
  const header = [
    "alert_id", "step", "type", "amount", "origin_account", "destination_account",
    "risk_score", "band", "status", "at_or_above_threshold",
  ];
  const lines = rows.map((a) => {
    const acc = accounts[a.id];
    return [
      a.id, a.step, a.type, a.amount, acc?.orig ?? "", acc?.dest ?? "",
      a.riskScore.toFixed(4), a.band, a.status, a.riskScore >= threshold ? "yes" : "no",
    ].map(csvCell).join(",");
  });
  return [header.join(","), ...lines].join("\r\n");
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function useDetect(tick: number) {
  const { state, reload } = useResource<DetectRaw>(
    () =>
      Promise.all([api.getAlerts(), api.getThreshold(), api.getMetrics()]).then(
        ([alerts, threshold, metrics]) => ({ alerts, threshold, metrics }),
      ),
    [tick],
  );
  const [model, setModel] = useState<string | null>(null);
  const [filters, setFilters] = useState<DetectFilters>(DEFAULT_FILTERS);
  const [rules, setRules] = useState<DetectRules>(DEFAULT_RULES);
  const [accounts, setAccounts] = useState<Record<string, AccountPair>>({});
  const [accountsLoading, setAccountsLoading] = useState(false);

  const alerts = state.status === "ready" ? state.data.alerts : null;
  const idsKey = useMemo(() => (alerts ? alerts.map((a) => a.id).join("|") : ""), [alerts]);

  useEffect(() => {
    if (!alerts || alerts.length === 0) {
      setAccounts({});
      setAccountsLoading(false);
      return;
    }
    let on = true;
    setAccountsLoading(true);
    Promise.all(
      alerts.map(async (a): Promise<readonly [string, AccountPair]> => {
        try {
          const c = await api.getCase(a.id);
          const flagged = c.events.find((e) => e.flagged) ?? c.events[0];
          return [a.id, { orig: flagged?.from ?? "", dest: flagged?.to ?? "" }] as const;
        } catch {
          return [a.id, { orig: "", dest: "" }] as const;
        }
      }),
    ).then((entries) => {
      if (!on) return;
      const map: Record<string, AccountPair> = {};
      for (const [id, pair] of entries) map[id] = pair;
      setAccounts(map);
      setAccountsLoading(false);
    });
    return () => {
      on = false;
    };
    // Re-run only when the alert id set changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  const data = useMemo(() => {
    if (state.status !== "ready") return null;
    const { alerts: all, threshold, metrics } = state.data;

    const minStep = all.length > 0 ? all.reduce((m, a) => Math.min(m, a.step), Infinity) : 0;
    const maxStep = all.length > 0 ? all.reduce((m, a) => Math.max(m, a.step), -Infinity) : 0;

    const ruleRows = all.filter((a) =>
      a.riskScore >= rules.scoreFloor
      && a.amount >= rules.minAmount
      && (!rules.highBandOnly || a.band === "High")
      && (rules.keepReviewed || a.status !== "Reviewed"),
    );

    const hLo = Math.min(filters.hourMin ?? minStep, filters.hourMax ?? maxStep);
    const hHi = Math.max(filters.hourMin ?? minStep, filters.hourMax ?? maxStep);
    const rLo = Math.min(filters.riskMin ?? 0, filters.riskMax ?? 1);
    const rHi = Math.max(filters.riskMin ?? 0, filters.riskMax ?? 1);
    const q = filters.query.trim().toLowerCase();

    const rows = ruleRows.filter((a) => {
      if (filters.alertsOnly && a.riskScore < threshold) return false;
      if (filters.type !== "All" && a.type !== filters.type) return false;
      if (filters.status !== "All" && a.status !== filters.status) return false;
      if (a.step < hLo || a.step > hHi) return false;
      if (a.riskScore < rLo || a.riskScore > rHi) return false;
      if (q) {
        const acc = accounts[a.id];
        const hit = a.id.toLowerCase().includes(q)
          || (acc !== undefined && (acc.orig.toLowerCase().includes(q) || acc.dest.toLowerCase().includes(q)));
        if (!hit) return false;
      }
      return true;
    });

    const scoreBins: ScoreBin[] = Array.from({ length: 10 }, (_, i) => {
      const lo = Math.round((0.5 + i * 0.05) * 100) / 100;
      const hi = Math.round((lo + 0.05) * 100) / 100;
      const n = all.filter((a) => a.riskScore >= lo && (i === 9 ? a.riskScore <= hi + 1e-9 : a.riskScore < hi)).length;
      return { b: lo.toFixed(2), n, hot: lo + 0.0001 >= threshold };
    });

    const models = Object.keys(metrics.models).map((name) => summarizeModel(name, metrics.models[name]));
    const chosen = model && models.some((m) => m.name === model)
      ? model
      : models.some((m) => m.name === metrics.pr_curve.model)
        ? metrics.pr_curve.model
        : (models[0]?.name ?? "");
    const activeModel: ModelSummary | null = chosen ? summarizeModel(chosen, metrics.models[chosen]) : null;

    return {
      allCount: all.length,
      total: all.length,
      rows,
      threshold,
      minStep,
      maxStep,
      scoreBins,
      rulesExcluded: all.length - ruleRows.length,
      effective: { hourMin: hLo, hourMax: hHi, riskMin: rLo, riskMax: rHi },
      models,
      modelNames: models.map((m) => m.name),
      activeModel,
      primaryModel: metrics.pr_curve.model,
    };
  }, [state, filters, rules, accounts, model]);

  const modelNames = data?.modelNames ?? [];
  const setModelName = (name: string) => setModel(name);
  const patchFilters = (patch: Partial<DetectFilters>) => setFilters((f) => ({ ...f, ...patch }));
  const patchRules = (patch: Partial<DetectRules>) => setRules((r) => ({ ...r, ...patch }));
  const resetFilters = () => setFilters(DEFAULT_FILTERS);
  const resetRules = () => setRules(DEFAULT_RULES);

  return {
    state, reload, data, accounts, accountsLoading, modelNames, setModelName,
    filters, patchFilters, resetFilters, rules, patchRules, resetRules,
  };
}
