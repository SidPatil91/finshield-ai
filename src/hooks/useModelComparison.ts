import { useMemo } from "react";
import * as api from "../api";
import type { BootstrapCI, MetricAtThreshold, MetricsResponse } from "../types";
import { pickModelMetric } from "./useOverview";
import { useResource } from "./useResource";

function rec(v: unknown): Record<string, unknown> | null {
  return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}
function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}
function num(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}
function strArr(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

const NUM_KEYS = [
  "precision", "recall", "f1", "pr_auc", "precision_at_k", "recall_at_k",
  "alerts_per_day", "threshold", "alerts", "k",
] as const;

function metricFromUnknown(v: unknown): Partial<MetricAtThreshold> {
  const r = rec(v);
  const out: Partial<MetricAtThreshold> = {};
  if (!r) return out;
  for (const key of NUM_KEYS) {
    const n = num(r[key]);
    if (n !== undefined) out[key] = n;
  }
  const cmRaw = rec(r.confusion_matrix);
  if (cmRaw) {
    const tn = num(cmRaw.tn);
    const fp = num(cmRaw.fp);
    const fn = num(cmRaw.fn);
    const tp = num(cmRaw.tp);
    if (tn !== undefined && fp !== undefined && fn !== undefined && tp !== undefined) {
      out.confusion_matrix = { tn, fp, fn, tp };
    }
  }
  const ciRaw = rec(r.bootstrap_ci_95);
  if (ciRaw) {
    const p = ciRaw.precision_ci95;
    const rc = ciRaw.recall_ci95;
    const resamples = num(ciRaw.resamples);
    if (
      Array.isArray(p) && p.length === 2 && typeof p[0] === "number" && typeof p[1] === "number"
      && Array.isArray(rc) && rc.length === 2 && typeof rc[0] === "number" && typeof rc[1] === "number"
      && resamples !== undefined
    ) {
      const ci: BootstrapCI = { resamples, precision_ci95: [p[0], p[1]], recall_ci95: [rc[0], rc[1]] };
      out.bootstrap_ci_95 = ci;
    }
  }
  return out;
}

function hasMetric(m: Partial<MetricAtThreshold>): boolean {
  return m.precision !== undefined || m.recall !== undefined || m.pr_auc !== undefined || m.confusion_matrix !== undefined;
}

interface LeakageReading {
  description: string;
  balanceColumns: string[];
  usesIsFlaggedFraud: boolean;
  metric: Partial<MetricAtThreshold>;
  prAucDifference?: number;
}

function readLeakage(v: unknown): LeakageReading | null {
  const r = rec(v);
  if (!r) return null;
  const test = rec(r.test);
  const metric = metricFromUnknown(test?.at_chosen_threshold);
  const prAuc = num(test?.pr_auc);
  if (prAuc !== undefined && metric.pr_auc === undefined) metric.pr_auc = prAuc;
  const comp = rec(r.comparison);
  return {
    description: str(r.description),
    balanceColumns: strArr(r.balance_columns_added),
    usesIsFlaggedFraud: r.uses_isFlaggedFraud === true,
    metric,
    prAucDifference: num(comp?.pr_auc_difference),
  };
}

export interface ModelComparisonRow {
  id: string;
  name: string;
  description: string;
  metric: Partial<MetricAtThreshold>;
  usesBalanceColumns: boolean;
  usesIsFlaggedFraud: boolean;
  isLeakage: boolean;
}

export interface BalanceChartRow {
  metric: string;
  withoutBalances: number | null;
  withBalances: number | null;
}

export interface ModelComparisonData {
  rows: ModelComparisonRow[];
  main: ModelComparisonRow | null;
  leakage: ModelComparisonRow | null;
  balanceChart: BalanceChartRow[];
  balanceColumns: string[];
  balanceNote: string;
  testSteps: [number, number] | null;
  resamples: number | null;
  prAucDifference: number | null;
}

const BALANCE_NOTE =
  "Balance columns are excluded from the main model and from Detect queue scores. In PaySim they are label-derived — balances move when fraud occurs — so they leak the answer and inflate offline scores. They appear only in this labelled leakage comparison.";

export function buildModelComparison(metrics: MetricsResponse): ModelComparisonData {
  const primary = metrics.pr_curve.model;
  const names = Object.keys(metrics.models);
  const ordered = [
    ...(names.includes(primary) ? [primary] : []),
    ...names.filter((n) => n !== primary),
  ];
  const rows: ModelComparisonRow[] = [];
  for (const name of ordered) {
    const report = metrics.models[name];
    if (!report) continue;
    const metric = pickModelMetric(report);
    if (!hasMetric(metric)) continue;
    rows.push({
      id: name,
      name,
      description: report.description ?? "",
      metric,
      usesBalanceColumns: report.uses_balance_columns === true,
      usesIsFlaggedFraud: report.uses_isFlaggedFraud === true,
      isLeakage: false,
    });
  }

  const leak = readLeakage(metrics.leakage);
  let leakage: ModelComparisonRow | null = null;
  if (leak && hasMetric(leak.metric)) {
    leakage = {
      id: "leakage",
      name: "leakage",
      description: leak.description || "Labelled leakage comparison: same model with balance columns added.",
      metric: leak.metric,
      usesBalanceColumns: true,
      usesIsFlaggedFraud: leak.usesIsFlaggedFraud,
      isLeakage: true,
    };
    rows.push(leakage);
  }

  const main = rows.find((r) => r.id === primary)
    ?? rows.find((r) => !r.isLeakage && !r.usesBalanceColumns)
    ?? rows.find((r) => !r.isLeakage)
    ?? null;
  const leakRow = leakage ?? rows.find((r) => r.isLeakage) ?? null;

  const balanceChart: BalanceChartRow[] = [];
  if (main && leakRow) {
    const points: [string, keyof MetricAtThreshold][] = [
      ["PR-AUC", "pr_auc"],
      ["Precision", "precision"],
      ["Recall", "recall"],
    ];
    for (const [metric, key] of points) {
      const a = main.metric[key];
      const b = leakRow.metric[key];
      if (typeof a === "number" && typeof b === "number") {
        balanceChart.push({ metric, withoutBalances: a, withBalances: b });
      }
    }
  }

  const test = metrics.dataset_summary.splits.test;
  const testSteps: [number, number] | null = test && test.steps.length >= 2
    ? [test.steps[0], test.steps[test.steps.length - 1]]
    : null;
  const resamples = rows
    .map((r) => r.metric.bootstrap_ci_95?.resamples)
    .find((n): n is number => typeof n === "number") ?? null;

  return {
    rows,
    main,
    leakage: leakRow,
    balanceChart,
    balanceColumns: leak?.balanceColumns ?? [],
    balanceNote: BALANCE_NOTE,
    testSteps,
    resamples,
    prAucDifference: leak?.prAucDifference ?? null,
  };
}

export function useModelComparison() {
  const { state, reload } = useResource<MetricsResponse>(() => api.getMetrics(), []);
  const data = useMemo(
    () => (state.status === "ready" ? buildModelComparison(state.data) : null),
    [state],
  );
  return { state, data, reload };
}
