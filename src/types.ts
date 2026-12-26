// Shared types. JSON contract types mirror public/data/*.json exports from notebooks/.
export type DataFile = "alerts.json" | "drift.json" | "graph.json" | "metrics.json" | "model_card.json";
export type Band = "High" | "Medium" | "Low";
export type NodeKind = "account" | "device" | "merchant";
export type TxType = "TRANSFER" | "CASH_OUT";

export type Role = "Investigator" | "Model-risk reviewer";
export type Outcome = "Suspicious" | "Likely legitimate" | "Needs review";
export type AlertState =
  | { status: "open" }
  | { status: "investigating"; openedAt: string; by: Role }
  | { status: "resolved"; outcome: Outcome; note: string; at: string; by: Role };

export function assertNever(value: never): never {
  throw new Error(`Unhandled case: ${JSON.stringify(value)}`);
}

export function alertStateLabel(state: AlertState): string {
  switch (state.status) {
    case "open":
      return "Open";
    case "investigating":
      return `Investigating (${state.by})`;
    case "resolved":
      return `Resolved: ${state.outcome}`;
    default:
      return assertNever(state);
  }
}

// ---- alerts.json ----
export interface AlertRow {
  id: string;
  step: number;
  type: TxType;
  amount: number;
  nameOrig: string;
  nameDest: string;
  score: number;
  label: 0 | 1;
  reasons: string[];
}
export interface AlertsResponse {
  seed: number;
  source: string;
  threshold: number;
  syntheticNote: string;
  rows: AlertRow[];
}

// ---- graph.json ----
export interface GraphNode {
  id: string;
  kind: NodeKind;
  label: string;
  hop: number;
  synthetic: boolean;
}
export interface GraphEdge {
  source: string;
  target: string;
  step: number;
  amount: number;
  type: string;
  isFraud: 0 | 1;
  synthetic: boolean;
  hop: number;
}
export interface GraphCase {
  alertId: string;
  step: number;
  score: number;
  label: 0 | 1;
  nodes: GraphNode[];
  edges: GraphEdge[];
  syntheticDeviceCount: number;
}
export interface GraphResponse {
  seed: number;
  source: string;
  hopLimit: number;
  nodeCapPerAlert: number;
  syntheticDeviceDisclaimer: string;
  cases: GraphCase[];
}

// ---- drift.json ----
export interface DriftWindow {
  name: string;
  a: [number, number];
  b: [number, number];
}
export interface DriftSide {
  start: number;
  end: number;
  n: number;
}
export interface DriftBin {
  bin: string;
  A: number;
  B: number;
}
export type DriftDecision = "Review recommended" | "No action";
export interface DriftPair {
  feature: string;
  windowA: DriftSide;
  windowB: DriftSide;
  seasonalityMatched: boolean;
  synthetic: boolean;
  psi: number;
  ks: number;
  pValue: number;
  wasserstein: number;
  status: DriftDecision;
  bins: DriftBin[];
  note?: string;
}
export interface AlertRateDay {
  dayIndex: number;
  stepStart: number;
  stepEnd: number;
  rows: number;
  alerts: number;
  alertRate: number;
  fraud: number;
  labelsMatured: boolean;
}
export interface DriftScenario extends Omit<DriftPair, "seasonalityMatched" | "note"> {
  name: string;
  description: string;
}
export interface LabelDelayRow {
  delaySteps: number;
  windowStart: number;
  windowEnd: number;
  rows: number;
  alerts: number;
  fraud: number;
  precision: number;
  recall: number;
  prAuc: number;
  labelsMatured: boolean;
  synthetic: boolean;
}
export interface DriftResponse {
  seed: number;
  source: string;
  threshold: number;
  windows: DriftWindow[];
  features: string[];
  pairwise: DriftPair[];
  seasonalityMatched: DriftPair[];
  seasonalityMatchedDefinition: string;
  alertRateByDay: AlertRateDay[];
  scenarios: DriftScenario[];
  labelDelay: { definition: string; rows: LabelDelayRow[] };
  notes: string[];
}

// ---- metrics.json ----
export interface SplitSummary {
  steps: [number, number];
  rows: number;
  fraud: number;
  fraud_rate: number;
}
export interface DatasetSummary {
  source: string;
  raw_rows: number;
  kept_rows: number;
  kept_types: string[];
  types_kept: Record<string, { rows: number; fraud: number }>;
  fraud_rows: number;
  fraud_rate: number;
  splits: Record<string, SplitSummary>;
  alert_budget: {
    alerts_per_day: number;
    validation_days: number;
    validation_target_alerts: number;
    test_days: number;
    test_k: number;
  };
  history_window_steps: number;
}
export interface ConfusionMatrix {
  tn: number;
  fp: number;
  fn: number;
  tp: number;
}
export interface BootstrapCI {
  resamples: number;
  precision_ci95: [number, number];
  recall_ci95: [number, number];
}
export interface MetricAtThreshold {
  threshold: number;
  alerts: number;
  alerts_per_day: number;
  precision: number;
  recall: number;
  f1: number;
  pr_auc: number;
  k: number;
  precision_at_k: number;
  recall_at_k: number;
  confusion_matrix: ConfusionMatrix;
  bootstrap_ci_95?: BootstrapCI;
}
export interface ModelTestMetrics extends Partial<MetricAtThreshold> {
  validation_threshold_for_50_per_day?: number;
  at_chosen_threshold?: MetricAtThreshold;
  at_0_5?: MetricAtThreshold;
}
export interface ModelReport {
  description: string;
  features?: string[];
  uses_balance_columns?: boolean;
  uses_isFlaggedFraud?: boolean;
  test: ModelTestMetrics;
}
export interface PRCurvePoint {
  threshold: number;
  precision: number;
  recall: number;
}
export interface MetricsResponse {
  dataset_summary: DatasetSummary;
  models: Record<string, ModelReport>;
  pr_curve: { model: string; points: PRCurvePoint[] };
  leakage: Record<string, unknown>;
  feature_coverage: Record<string, unknown>;
  threshold_policy: {
    alerts_per_day: number;
    chosen_on: string;
    applied_to: string;
    reported_at_0_5: boolean;
  };
  notes: string[];
}

// ---- model_card.json ----
export interface ModelCardResponse {
  seed: number;
  provenance: {
    dataset: string;
    rawCsv: string;
    rawRows: number;
    keptRows: number;
    keptTypes: string[];
    fraudRows: number;
    modelArtifact: string;
    scoredArtifact: string;
    scripts: string[];
  };
  preprocessing: {
    features: string[];
    coreFeatures: string[];
    historyFeatures: string[];
    historyWindowSteps: number;
    historyStrictlyEarlierStepsOnly: boolean;
    excludedFromMainModel: string[];
    classImbalanceHandling: string;
  };
  split: {
    policy: string;
    train: { steps: number[]; rows: number; fraud: number };
    validation: { steps: number[]; rows: number; fraud: number };
    test: { steps: number[]; rows: number; fraud: number };
    threshold: number;
    thresholdPolicy: string;
    testMetricsAtChosenThreshold: {
      precision: number;
      recall: number;
      f1: number;
      pr_auc: number;
      confusion_matrix: ConfusionMatrix;
    };
  };
  classImbalance: {
    keptFraudRate: number;
    testFraudRate: number;
    testFraudRows: number;
    testRows: number;
    note: string;
  };
  reasonsMethod: { global: string; perAlert: string; caveat: string };
  limitations: string[];
}

// ---- screen-facing view models and adapters ----
export interface Alert {
  id: string;
  step: number;
  type: TxType;
  amount: number;
  riskScore: number;
  band: Band;
  status: "New" | "Reviewed";
  state: AlertState;
}
export interface Link {
  id: string;
  kind: NodeKind;
  label: string;
  strength: "strong" | "weak";
}
export interface EventRow {
  step: number;
  type: string;
  amount: number;
  from: string;
  to: string;
  flagged?: boolean;
}
export interface Hop2 {
  parent: string;
  id: string;
  kind: NodeKind;
  label: string;
}
export interface CaseDetail {
  alert: Alert;
  reasons: { text: string; weight: number }[];
  links: Link[];
  hop2: Hop2[];
  events: EventRow[];
  review?: { outcome: Outcome; note: string };
}
export interface DriftResult {
  feature: "amount" | "frequency" | "alertRate";
  unit: string;
  split: number;
  cutoff: number;
  maxStep: number;
  bins: DriftBin[];
  trend: { step: number; value: number }[];
  psi: number;
  ks: number;
  status: DriftDecision;
  labelsMaturedA: boolean;
  labelsMaturedB: boolean;
}
export interface CurvePoint {
  t: number;
  alerts: number;
  caught: number;
  falseAlerts: number;
}
export interface Counts {
  alerts: number;
  caught: number;
  falseAlerts: number;
}
export interface Replay {
  threshold: number;
  current: number;
  before: Counts;
  after: Counts;
  n: number;
  totalFraud: number;
}
export interface Ledger {
  total: number;
  counts: Record<Outcome, number>;
  byBand: { band: Band; n: number; suspicious: number }[];
}
export interface AuditEntry {
  at: string;
  role: Role;
  text: string;
  supersedes?: string;
}

// ---- Feedback ledger: persistent, append-only reviewer outcome entries ----
export interface LedgerRecord {
  id: string;
  at: string;
  role: Role;
  alertId: string;
  band: Band;
  state: AlertState;
  note: string;
  simulated: boolean;
  supersedes?: string;
}

export interface LedgerBandSummary {
  band: Band;
  n: number;
  suspicious: number;
}

export interface LedgerSummary {
  total: number;
  resolved: number;
  counts: Record<Outcome, number>;
  byBand: LedgerBandSummary[];
}

export function ledgerOutcome(record: LedgerRecord): Outcome | null {
  switch (record.state.status) {
    case "open":
    case "investigating":
      return null;
    case "resolved":
      return record.state.outcome;
    default:
      return assertNever(record.state);
  }
}
