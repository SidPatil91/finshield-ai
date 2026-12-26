import { useCallback, useEffect, useMemo, useState } from "react";
import * as api from "../api";
import type {
  AlertRateDay, DriftBin, DriftDecision, DriftPair, DriftResponse, DriftScenario, LabelDelayRow,
} from "../types";

export type DriftView = "observed" | "seasonality";
export type LabelDelay = 0 | 24 | 48 | 72;
export const LABEL_DELAYS: readonly LabelDelay[] = [0, 24, 48, 72];

/** Shared shape used by the statistics table and charts (pair, matched pair or scenario). */
export interface DriftRecord {
  key: string;
  feature: string;
  windowA: DriftPair["windowA"];
  windowB: DriftPair["windowB"];
  psi: number;
  ks: number;
  pValue: number;
  wasserstein: number;
  status: DriftDecision;
  bins: DriftBin[];
  synthetic: boolean;
  note?: string;
  seasonalityMatched: boolean;
  matchingVariable?: boolean;
}

export const FEATURE_LABELS: Record<string, string> = {
  amount: "Amount",
  type: "Transaction type",
  hour: "Hour of day",
  score: "Model score",
  orig_sent_24h: "Sender transfers (24h)",
  dest_recv_24h: "Recipient receives (24h)",
  dest_seen_before: "Recipient seen before",
  orig_prev_transfer_dest: "Prior transfer destination",
};

export const featureLabel = (f: string) => FEATURE_LABELS[f] ?? f.replace(/_/g, " ");

export function useDrift() {
  const [report, setReport] = useState<DriftResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  const [feature, setFeature] = useState("amount");
  const [view, setView] = useState<DriftView>("observed");
  const [delay, setDelay] = useState<LabelDelay>(0);
  const [scenarioName, setScenarioName] = useState<string | null>(null);
  const [checks, setChecks] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let on = true;
    setLoading(true);
    setError(null);
    api.getDriftReport()
      .then((r) => { if (on) { setReport(r); setLoading(false); } })
      .catch((err: unknown) => {
        if (!on) return;
        setError(err instanceof Error ? err.message : "Could not load drift.json. Retry loading.");
        setLoading(false);
      });
    return () => { on = false; };
  }, [reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  const scenario: DriftScenario | null = useMemo(
    () => (scenarioName ? report?.scenarios.find((s) => s.name === scenarioName) ?? null : null),
    [report, scenarioName],
  );

  const observed = useMemo<DriftRecord[]>(() => {
    if (!report) return [];
    if (view === "observed") {
      return report.pairwise.map((p, i) => ({
        key: `obs-${p.feature}-${p.windowA.start}-${i}`,
        feature: p.feature,
        windowA: p.windowA,
        windowB: p.windowB,
        psi: p.psi, ks: p.ks, pValue: p.pValue, wasserstein: p.wasserstein,
        status: p.status, bins: p.bins, synthetic: p.synthetic, note: p.note,
        seasonalityMatched: false,
      }));
    }
    // Seasonality-matched: keep the matched records from data. Hour of day and
    // transaction type are the matching variables, so conditioning on them
    // leaves no residual shift; they are shown as matched with no statistics.
    const matchedFeatures = new Set(report.seasonalityMatched.map((p) => p.feature));
    const matched: DriftRecord[] = report.seasonalityMatched.map((p, i) => ({
      key: `sm-${p.feature}-${p.windowA.start}-${i}`,
      feature: p.feature,
      windowA: p.windowA,
      windowB: p.windowB,
      psi: p.psi, ks: p.ks, pValue: p.pValue, wasserstein: p.wasserstein,
      status: p.status, bins: p.bins, synthetic: p.synthetic, note: p.note,
      seasonalityMatched: true,
    }));
    const matchingVars = report.features.filter(
      (f) => (f === "hour" || f === "type") && !matchedFeatures.has(f),
    );
    const basePair = report.pairwise.find((p) => p.windowB.start === 621 && p.feature === "score")
      ?? report.pairwise.find((p) => p.windowB.start === 621);
    for (const f of matchingVars) {
      const src = report.pairwise.find((p) => p.feature === f && p.windowB.start === 621) ?? basePair;
      if (!src) continue;
      matched.push({
        key: `matchvar-${f}`,
        feature: f,
        windowA: src.windowA,
        windowB: src.windowB,
        psi: 0, ks: 0, pValue: 1, wasserstein: 0,
        status: "No action", bins: [],
        synthetic: false,
        note: `${featureLabel(f)} is the matching variable; both windows are conditioned on it, so no residual shift is measured.`,
        seasonalityMatched: true,
        matchingVariable: true,
      });
    }
    return matched;
  }, [report, view]);

  const scenarioRecord: DriftRecord | null = useMemo(() => {
    if (!scenario) return null;
    return {
      key: `scenario-${scenario.name}`,
      feature: scenario.feature,
      windowA: scenario.windowA,
      windowB: scenario.windowB,
      psi: scenario.psi, ks: scenario.ks, pValue: scenario.pValue, wasserstein: scenario.wasserstein,
      status: scenario.status, bins: scenario.bins, synthetic: scenario.synthetic,
      seasonalityMatched: false,
    };
  }, [scenario]);

  const records = useMemo(
    () => (scenarioRecord ? [scenarioRecord] : observed),
    [scenarioRecord, observed],
  );

  const features = useMemo(() => {
    const seen: string[] = [];
    for (const r of records) if (!seen.includes(r.feature)) seen.push(r.feature);
    return seen;
  }, [records]);

  const activeFeature = features.includes(feature) ? feature : features[0] ?? feature;
  const activeRecord = useMemo(
    () => records.find((r) => r.feature === activeFeature) ?? records[0] ?? null,
    [records, activeFeature],
  );

  const maxStep = useMemo(() => {
    if (!report) return 0;
    let m = 0;
    for (const p of [...report.pairwise, ...report.seasonalityMatched, ...report.scenarios]) {
      m = Math.max(m, p.windowB.end);
    }
    for (const d of report.alertRateByDay) m = Math.max(m, d.stepEnd);
    return m;
  }, [report]);

  const cutoff = Math.max(0, maxStep - delay);

  const delayRows = useMemo<LabelDelayRow[]>(() => {
    if (!report) return [];
    return report.labelDelay.rows
      .filter((r) => r.delaySteps === delay && r.labelsMatured && r.windowEnd <= cutoff)
      .sort((a, b) => a.windowStart - b.windowStart);
  }, [report, delay, cutoff]);

  const alertDays = useMemo<AlertRateDay[]>(() => report?.alertRateByDay ?? [], [report]);

  return {
    report, loading, error, retry,
    feature: activeFeature, setFeature,
    view, setView,
    delay, setDelay,
    scenarioName, setScenarioName, scenario,
    records, activeRecord, maxStep, cutoff,
    delayRows, alertDays,
    checks, setChecks,
  };
}
