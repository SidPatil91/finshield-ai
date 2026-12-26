import { useMemo } from "react";
import * as api from "../api";
import type {
  Alert, DriftPair, DriftResponse, Ledger, MetricAtThreshold, MetricsResponse, ModelReport,
} from "../types";
import { useResource } from "./useResource";

export interface OverviewRaw {
  alerts: Alert[];
  threshold: number;
  ledger: Ledger;
  metrics: MetricsResponse;
  drift: DriftResponse;
}

export interface ActivityPoint {
  day: number;
  label: string;
  stepStart: number;
  stepEnd: number;
  fresh: number;
  reviewed: number;
  total: number;
}

export interface RiskBin {
  label: string;
  lo: number;
  hi: number;
  count: number;
  atOrAbove: boolean;
}

export interface DriftTrendPoint {
  day: number;
  rate: number;
  alerts: number;
  matured: boolean;
}

export interface DriftSummary {
  pairs: number;
  review: number;
  noAction: number;
  syntheticPairs: number;
  worst: { feature: string; psi: number; status: DriftPair["status"]; scope: string } | null;
  days: number;
  maturedDays: number;
  latestRate: number | null;
  latestDay: number | null;
  trend: DriftTrendPoint[];
  definition: string;
  notes: string[];
}

export interface ModelSummary {
  name: string;
  description: string;
  m: Partial<MetricAtThreshold>;
  usesBalanceColumns: boolean;
  usesIsFlaggedFraud: boolean;
}

export interface OverviewData {
  alerts: Alert[];
  threshold: number;
  ledger: Ledger;
  awaiting: number;
  reviewedAlerts: number;
  highBand: number;
  activity: ActivityPoint[];
  riskBins: RiskBin[];
  bandCounts: { band: string; count: number }[];
  belowRange: number;
  drift: DriftSummary;
  models: ModelSummary[];
  primaryModel: string;
  dataset: { keptRows: number; fraudRate: number; testRows: number; testFraud: number };
}

export function pickModelMetric(report: ModelReport): Partial<MetricAtThreshold> {
  const test = report.test as ModelReport["test"] | undefined;
  return test?.at_chosen_threshold ?? test ?? {};
}

export function summarizeModel(name: string, report: ModelReport): ModelSummary {
  const r = report as ModelReport | null | undefined;
  return {
    name,
    description: r?.description ?? "",
    m: r ? pickModelMetric(r) : {},
    usesBalanceColumns: r?.uses_balance_columns === true,
    usesIsFlaggedFraud: r?.uses_isFlaggedFraud === true,
  };
}

const DAY = 24;

export function buildOverview(raw: OverviewRaw): OverviewData {
  const { alerts, threshold, ledger, metrics, drift } = raw;

  const minStep = alerts.reduce((m, a) => Math.min(m, a.step), Infinity);
  const maxStep = alerts.reduce((m, a) => Math.max(m, a.step), -Infinity);
  const activity: ActivityPoint[] = [];
  if (alerts.length > 0) {
    const firstDay = Math.floor((minStep - 1) / DAY);
    const lastDay = Math.floor((maxStep - 1) / DAY);
    for (let day = firstDay; day <= lastDay; day++) {
      const stepStart = day * DAY + 1;
      const stepEnd = stepStart + DAY - 1;
      const rows = alerts.filter((a) => a.step >= stepStart && a.step <= stepEnd);
      const reviewed = rows.filter((a) => a.status === "Reviewed").length;
      activity.push({
        day,
        label: `Day ${day + 1}`,
        stepStart,
        stepEnd,
        fresh: rows.length - reviewed,
        reviewed,
        total: rows.length,
      });
    }
  }

  const riskBins: RiskBin[] = Array.from({ length: 10 }, (_, i) => {
    const lo = Math.round((0.5 + i * 0.05) * 100) / 100;
    const hi = Math.round((lo + 0.05) * 100) / 100;
    const count = alerts.filter((a) =>
      a.riskScore >= lo && (i === 9 ? a.riskScore <= hi + 1e-9 : a.riskScore < hi),
    ).length;
    return { label: lo.toFixed(2), lo, hi, count, atOrAbove: lo + 0.0001 >= threshold };
  });
  const belowRange = alerts.filter((a) => a.riskScore < 0.5).length;

  const bandCounts = (["High", "Medium", "Low"] as const).map((band) => ({
    band,
    count: alerts.filter((a) => a.band === band).length,
  }));

  const pairs = drift.pairwise;
  const review = pairs.filter((p) => p.status === "Review recommended").length;
  const noAction = pairs.filter((p) => p.status === "No action").length;
  const worstPair = pairs.reduce<DriftPair | null>((best, p) => (best === null || p.psi > best.psi ? p : best), null);
  const days = drift.alertRateByDay.length;
  const maturedDays = drift.alertRateByDay.filter((d) => d.labelsMatured).length;
  const lastDay = drift.alertRateByDay.length > 0 ? drift.alertRateByDay[drift.alertRateByDay.length - 1] : null;
  const driftSummary: DriftSummary = {
    pairs: pairs.length,
    review,
    noAction,
    syntheticPairs: pairs.filter((p) => p.synthetic).length,
    worst: worstPair
      ? {
          feature: worstPair.feature,
          psi: worstPair.psi,
          status: worstPair.status,
          scope: `steps ${worstPair.windowA.start}–${worstPair.windowA.end} vs ${worstPair.windowB.start}–${worstPair.windowB.end}`,
        }
      : null,
    days,
    maturedDays,
    latestRate: lastDay ? lastDay.alertRate * 100 : null,
    latestDay: lastDay ? lastDay.dayIndex + 1 : null,
    trend: drift.alertRateByDay.map((d) => ({
      day: d.dayIndex + 1,
      rate: Math.round(d.alertRate * 100 * 100) / 100,
      alerts: d.alerts,
      matured: d.labelsMatured,
    })),
    definition: drift.seasonalityMatchedDefinition,
    notes: drift.notes,
  };

  const modelNames = Object.keys(metrics.models);
  const primaryModel = modelNames.includes(metrics.pr_curve.model)
    ? metrics.pr_curve.model
    : (modelNames[0] ?? "");
  const models = modelNames.map((name) => summarizeModel(name, metrics.models[name]));

  const ds = metrics.dataset_summary;
  const testSplit = ds.splits.test;

  return {
    alerts,
    threshold,
    ledger,
    awaiting: alerts.filter((a) => a.status === "New").length,
    reviewedAlerts: alerts.filter((a) => a.status === "Reviewed").length,
    highBand: alerts.filter((a) => a.band === "High").length,
    activity,
    riskBins,
    bandCounts,
    belowRange,
    drift: driftSummary,
    models,
    primaryModel,
    dataset: {
      keptRows: ds.kept_rows,
      fraudRate: ds.fraud_rate,
      testRows: testSplit?.rows ?? 0,
      testFraud: testSplit?.fraud ?? 0,
    },
  };
}

export function useOverview(tick: number) {
  const { state, reload } = useResource<OverviewRaw>(
    () =>
      Promise.all([
        api.getAlerts(),
        api.getThreshold(),
        api.getMetrics(),
        api.getDriftReport(),
        api.getLedger(),
      ]).then(([alerts, threshold, metrics, drift, ledger]) => ({
        alerts, threshold, metrics, drift, ledger,
      })),
    [tick],
  );

  const data = useMemo(
    () => (state.status === "ready" ? buildOverview(state.data) : null),
    [state],
  );

  return { state, data, reload };
}
