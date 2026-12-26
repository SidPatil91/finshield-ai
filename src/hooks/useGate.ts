import { useEffect, useState } from "react";
import * as api from "../api";
import type {
  AlertState, LedgerRecord, MetricAtThreshold, MetricsResponse, ModelReport, Outcome, Replay,
} from "../types";
import { pickModelMetric } from "./useOverview";
import { useResource } from "./useResource";

export type ChallengerSlot = "main" | "logistic" | "rules";

export interface ChallengerRow {
  slot: ChallengerSlot;
  label: string;
  modelName: string | null;
  description: string;
  available: boolean;
  k: number | null;
  alertsPerDay: number | null;
  precisionAtK: number | null;
  recallAtK: number | null;
  prAuc: number | null;
  testN: number | null;
  testFraud: number | null;
}

export interface ChallengerTable {
  rows: ChallengerRow[];
  budgetK: number | null;
  budgetMatches: boolean;
  testRows: number;
  testFraud: number;
  testSteps: [number, number] | null;
}

export interface ReviewedReplayRow {
  id: string;
  score: number;
  outcome: Outcome;
  simulated: boolean;
  alertedBefore: boolean;
  alertedAfter: boolean;
}

export interface ReviewedReplayTotals {
  alerted: number;
  suspicious: number;
}

export interface ReviewedReplay {
  rows: ReviewedReplayRow[];
  n: number;
  resolvedCount: number;
  excluded: number;
  simulated: number;
  before: ReviewedReplayTotals;
  after: ReviewedReplayTotals;
  outcomes: Record<Outcome, number>;
}

export interface GateData {
  cur: number;
  rp: Replay;
  challengers: ChallengerTable;
}

const SLOT_LABEL: Record<ChallengerSlot, string> = {
  main: "Main model",
  logistic: "Logistic regression",
  rules: "Rules",
};

const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

function metricForModel(report: ModelReport | null | undefined): Partial<MetricAtThreshold> {
  if (!report) return {};
  const base = pickModelMetric(report) ?? {};
  const top = report.test;
  const out: Partial<MetricAtThreshold> = { ...base };
  if (out.precision_at_k === undefined && typeof top?.precision_at_k === "number") out.precision_at_k = top.precision_at_k;
  if (out.recall_at_k === undefined && typeof top?.recall_at_k === "number") out.recall_at_k = top.recall_at_k;
  if (out.k === undefined && typeof top?.k === "number") out.k = top.k;
  if (out.alerts_per_day === undefined && typeof top?.alerts_per_day === "number") out.alerts_per_day = top.alerts_per_day;
  if (out.pr_auc === undefined && typeof top?.pr_auc === "number") out.pr_auc = top.pr_auc;
  return out;
}

function isLeakage(report: ModelReport | null | undefined): boolean {
  return report?.uses_balance_columns === true || report?.uses_isFlaggedFraud === true;
}

function matchesLogistic(text: string): boolean {
  return /logistic|log[\s_-]*reg(?:ression)?|\blr\b/.test(text);
}

function matchesRules(text: string): boolean {
  return /\brules?\b|rule[\s_-]*based|heuristic/.test(text);
}

function rowFor(
  slot: ChallengerSlot,
  entry: [string, ModelReport] | undefined,
  testRows: number,
  testFraud: number,
): ChallengerRow {
  if (!entry) {
    return {
      slot,
      label: SLOT_LABEL[slot],
      modelName: null,
      description: "Not exported in metrics.json.",
      available: false,
      k: null,
      alertsPerDay: null,
      precisionAtK: null,
      recallAtK: null,
      prAuc: null,
      testN: testRows > 0 ? testRows : null,
      testFraud: testRows > 0 ? testFraud : null,
    };
  }
  const [modelName, report] = entry;
  const metric = metricForModel(report);
  return {
    slot,
    label: SLOT_LABEL[slot],
    modelName,
    description: report?.description ?? "",
    available: true,
    k: num(metric.k),
    alertsPerDay: num(metric.alerts_per_day),
    precisionAtK: num(metric.precision_at_k),
    recallAtK: num(metric.recall_at_k),
    prAuc: num(metric.pr_auc),
    testN: testRows > 0 ? testRows : null,
    testFraud: testRows > 0 ? testFraud : null,
  };
}

export function buildChallengers(metrics: MetricsResponse): ChallengerTable {
  const test = metrics?.dataset_summary?.splits?.test;
  const testRows = test?.rows ?? 0;
  const testFraud = test?.fraud ?? 0;
  const testSteps: [number, number] | null =
    test?.steps && test.steps.length >= 2 ? [test.steps[0], test.steps[1]] : null;

  const allModels = metrics?.models ?? {};
  const entries = Object.entries(allModels).filter(
    (entry): entry is [string, ModelReport] => !!entry[1] && !isLeakage(entry[1]),
  );
  const primary = metrics?.pr_curve?.model ?? "";
  const primaryLower = primary.toLowerCase();
  const valueFallback = Object.values(allModels).find(
    (report): report is ModelReport => !!report && !isLeakage(report),
  );
  const mainEntry =
    entries.find(([name]) => name === primary)
    ?? entries.find(([name]) => primaryLower !== "" && name.toLowerCase().includes(primaryLower))
    ?? entries.find(([name, report]) => /main|primary/.test(`${name} ${report.description ?? ""}`.toLowerCase()))
    ?? entries[0]
    ?? (valueFallback ? [primary || "main", valueFallback] : undefined);

  const used = new Set<string>(mainEntry ? [mainEntry[0]] : []);
  const rest = entries.filter(([name]) => !used.has(name));
  const logisticEntry = rest.find(
    ([name, report]) =>
      matchesLogistic(name.toLowerCase()) || matchesLogistic((report.description ?? "").toLowerCase()),
  );
  if (logisticEntry) used.add(logisticEntry[0]);

  const ruleEntry =
    entries.find(([name, report]) => !used.has(name) && (matchesRules(name.toLowerCase()) || matchesRules((report.description ?? "").toLowerCase())));

  const rows = [
    rowFor("main", mainEntry, testRows, testFraud),
    rowFor("logistic", logisticEntry, testRows, testFraud),
    rowFor("rules", ruleEntry, testRows, testFraud),
  ];

  const budgets = rows
    .filter((row) => row.available)
    .map((row) => row.k)
    .filter((k): k is number => k !== null);
  const budgetMatches = budgets.length > 0 && budgets.every((k) => k === budgets[0]);
  const budgetK = budgetMatches ? budgets[0] : null;

  return { rows, budgetK, budgetMatches, testRows, testFraud, testSteps };
}

type ResolvedRecord = LedgerRecord & { state: Extract<AlertState, { status: "resolved" }> };

function isResolved(record: LedgerRecord): record is ResolvedRecord {
  return record.state.status === "resolved";
}

async function loadReviewed(entries: LedgerRecord[], cur: number, t: number): Promise<ReviewedReplay> {
  const latest = new Map<string, LedgerRecord>();
  entries.forEach((entry) => latest.set(entry.alertId, entry));
  const resolved = Array.from(latest.values()).filter(isResolved);

  const located = await Promise.all(
    resolved.map(async (record) => {
      try {
        const detail = await api.getCase(record.alertId);
        return { record, score: detail.alert.riskScore };
      } catch {
        return null;
      }
    }),
  );

  const outcomes: Record<Outcome, number> = {
    Suspicious: 0,
    "Likely legitimate": 0,
    "Needs review": 0,
  };
  const rows: ReviewedReplayRow[] = located
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .map(({ record, score }) => {
      const outcome = record.state.outcome;
      outcomes[outcome]++;
      return {
        id: record.alertId,
        score,
        outcome,
        simulated: record.simulated,
        alertedBefore: score >= cur,
        alertedAfter: score >= t,
      };
    })
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));

  const before: ReviewedReplayTotals = {
    alerted: rows.filter((row) => row.alertedBefore).length,
    suspicious: rows.filter((row) => row.alertedBefore && row.outcome === "Suspicious").length,
  };
  const after: ReviewedReplayTotals = {
    alerted: rows.filter((row) => row.alertedAfter).length,
    suspicious: rows.filter((row) => row.alertedAfter && row.outcome === "Suspicious").length,
  };

  return {
    rows,
    n: rows.length,
    resolvedCount: resolved.length,
    excluded: resolved.length - rows.length,
    simulated: rows.filter((row) => row.simulated).length,
    before,
    after,
    outcomes,
  };
}

function roundThreshold(value: number): number {
  return Math.round(value * 100) / 100;
}

export function useGate(tick: number, proposedThreshold?: { value: number; nonce: number } | null) {
  const [t, setT] = useState(() => roundThreshold(proposedThreshold?.value ?? 0.8));
  const proposalKey = `${t.toFixed(2)}:${proposedThreshold?.nonce ?? 0}`;

  useEffect(() => {
    if (proposedThreshold) setT(roundThreshold(proposedThreshold.value));
  }, [proposedThreshold]);

  const { state, reload } = useResource<GateData>(
    async () => {
      const [cur, rp, metrics] = await Promise.all([
        api.getThreshold(),
        api.replayThreshold(t),
        api.getMetrics(),
      ]);
      return { cur, rp, challengers: buildChallengers(metrics) };
    },
    [t, tick],
  );

  return { state, reload, t, setT, proposalKey };
}

export function useReviewedReplay(
  t: number,
  cur: number | null,
  tick: number,
  entries: LedgerRecord[],
) {
  const { state, reload } = useResource<ReviewedReplay>(
    () => {
      if (cur === null) return new Promise<ReviewedReplay>(() => undefined);
      return loadReviewed(entries, cur, t);
    },
    [t, cur, tick, entries],
  );
  return { state, reload };
}
