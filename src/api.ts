// Single data gateway. Fetches public/data/*.json once, caches in memory, and adapts to screen view models.
import type {
  Alert, AlertRow, AlertsResponse, AlertState, AuditEntry, Band, CaseDetail, Counts, CurvePoint,
  DataFile, DriftBin, DriftDecision, DriftPair, DriftResponse, DriftResult, EventRow, GraphCase,
  GraphResponse, Hop2, Ledger, Link, MetricsResponse, ModelCardResponse, Outcome, Replay, Role,
} from "./types";
import { assertNever } from "./types";

const cache = new Map<DataFile, Promise<unknown>>();

function loadOnce<T>(file: DataFile): Promise<T> {
  const hit = cache.get(file);
  if (hit) return hit as Promise<T>;
  const req = fetch(`./data/${file}`)
    .then(async (res) => {
      if (!res.ok) throw new Error(`Could not load ${file} (HTTP ${res.status}). Retry the page.`);
      return (await res.json()) as T;
    })
    .catch((err: unknown) => {
      cache.delete(file);
      throw err;
    });
  cache.set(file, req);
  return req;
}

const getAlertsData = () => loadOnce<AlertsResponse>("alerts.json");
const getGraphData = () => loadOnce<GraphResponse>("graph.json");
const getDriftData = () => loadOnce<DriftResponse>("drift.json");
export const getMetrics = () => loadOnce<MetricsResponse>("metrics.json");
export const getModelCard = () => loadOnce<ModelCardResponse>("model_card.json");
export const getGraph = getGraphData;
export const getDriftReport = getDriftData;

let threshold: number | null = null;
const states = new Map<string, AlertState>();
const audit: AuditEntry[] = [];

const now = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const band = (score: number): Band => (score >= 0.85 ? "High" : score >= 0.7 ? "Medium" : "Low");

function stateStatus(state: AlertState): Alert["status"] {
  switch (state.status) {
    case "open":
    case "investigating":
      return "New";
    case "resolved":
      return "Reviewed";
    default:
      return assertNever(state);
  }
}

function rowToAlert(row: AlertRow): Alert {
  const state: AlertState = states.get(row.id) ?? { status: "open" };
  return {
    id: row.id, step: row.step, type: row.type, amount: row.amount,
    riskScore: row.score, band: band(row.score), status: stateStatus(state), state,
  };
}

function reviewOf(state: AlertState): { outcome: Outcome; note: string } | undefined {
  switch (state.status) {
    case "resolved":
      return { outcome: state.outcome, note: state.note };
    case "open":
    case "investigating":
      return undefined;
    default:
      return assertNever(state);
  }
}

async function syncThreshold(): Promise<number> {
  if (threshold === null) {
    const data = await getAlertsData();
    threshold = data.threshold;
  }
  return threshold;
}

export async function getThreshold(): Promise<number> {
  return syncThreshold();
}

export async function getAlerts(): Promise<Alert[]> {
  const data = await getAlertsData();
  const t = await syncThreshold();
  return data.rows
    .filter((r) => r.score >= t || states.has(r.id))
    .map(rowToAlert)
    .sort((a, b) => b.riskScore - a.riskScore);
}

function buildLinks(gc: GraphCase | undefined): { links: Link[]; hop2: Hop2[] } {
  if (!gc) return { links: [], hop2: [] };
  const chosen = gc.nodes.filter((n) => n.hop === 1).slice(0, 4);
  if (chosen.length === 0) return { links: [], hop2: [] };
  const mapped: Link[] = chosen.map((n) => ({
    id: n.id, kind: n.kind, label: n.label,
    strength: n.synthetic ? "weak" : "strong",
  }));
  const ids = new Set(mapped.map((l) => l.id));
  const hop2: Hop2[] = gc.nodes
    .filter((n) => !ids.has(n.id))
    .slice(0, 3)
    .map((n) => {
      const edge = gc.edges.find(
        (e) => (e.source === n.id && ids.has(e.target)) || (e.target === n.id && ids.has(e.source)),
      );
      const other = edge ? (edge.source === n.id ? edge.target : edge.source) : mapped[0].id;
      return {
        parent: ids.has(other) ? other : mapped[0].id,
        id: n.id,
        kind: n.kind,
        label: n.label,
      };
    });
  return { links: mapped, hop2 };
}

export async function getCase(id: string): Promise<CaseDetail> {
  const [alertsData, graphData] = await Promise.all([getAlertsData(), getGraphData()]);
  const row = alertsData.rows.find((r) => r.id === id);
  if (!row) throw new Error(`Alert ${id} was not found in alerts.json.`);
  const gc = graphData.cases.find((c) => c.alertId === id);
  const { links, hop2 } = buildLinks(gc);
  const alert = rowToAlert(row);
  const share = row.reasons.length > 0 ? Math.round((100 / row.reasons.length) * 10) / 10 : 0;
  const reasons = row.reasons.map((text) => ({ text, weight: share }));

  const rowEvent: EventRow = {
    step: row.step, type: row.type, amount: row.amount,
    from: row.nameOrig, to: row.nameDest, flagged: true,
  };
  const edgeEvents: EventRow[] = (gc?.edges ?? [])
    .filter((e) => !e.synthetic)
    .sort((a, b) => a.step - b.step)
    .slice(0, 8)
    .map((e) => ({
      step: e.step, type: e.type, amount: e.amount, from: e.source, to: e.target,
      flagged: e.step === row.step && e.amount === row.amount && e.type === row.type,
    }));
  const events = [rowEvent, ...edgeEvents.filter((e) => !e.flagged)]
    .sort((a, b) => a.step - b.step)
    .slice(0, 10);

  const state: AlertState = states.get(id) ?? { status: "open" };
  return { alert, reasons, links, hop2, events, review: reviewOf(state) };
}

export async function saveOutcome(id: string, outcome: Outcome, note: string): Promise<void> {
  states.set(id, { status: "resolved", outcome, note, at: now(), by: "Investigator" });
}

// Threshold replay uses the row-level alerts export; it is the only scored row set in public/data.
async function maturedRows(): Promise<AlertRow[]> {
  const data = await getAlertsData();
  return data.rows;
}

function countsFrom(rows: AlertRow[], t: number): Counts {
  const al = rows.filter((r) => r.score >= t);
  const caught = al.filter((r) => r.label === 1).length;
  return { alerts: al.length, caught, falseAlerts: al.length - caught };
}

export async function getScores(): Promise<number[]> {
  const data = await getAlertsData();
  return data.rows.map((r) => r.score);
}

export async function getCurve(): Promise<CurvePoint[]> {
  const rows = await maturedRows();
  return Array.from({ length: 10 }, (_, i) => {
    const t = Math.round((0.5 + i * 0.05) * 100) / 100;
    return { t, ...countsFrom(rows, t) };
  });
}

export async function replayThreshold(t: number): Promise<Replay> {
  const [rows, current] = await Promise.all([maturedRows(), syncThreshold()]);
  return {
    threshold: t, current,
    before: countsFrom(rows, current), after: countsFrom(rows, t),
    n: rows.length, totalFraud: rows.filter((r) => r.label === 1).length,
  };
}

export async function approveThreshold(t: number): Promise<void> {
  const current = await syncThreshold();
  audit.unshift({
    at: now(), role: "Model-risk reviewer",
    text: `Threshold changed from ${current.toFixed(2)} to ${t.toFixed(2)} after replay review`,
  });
  threshold = t;
}

export async function rejectThreshold(t: number): Promise<void> {
  const current = await syncThreshold();
  audit.unshift({
    at: now(), role: "Model-risk reviewer",
    text: `Proposed threshold ${t.toFixed(2)} rejected, ${current.toFixed(2)} kept`,
  });
}

export async function getAuditLog(): Promise<AuditEntry[]> {
  return [...audit];
}

export async function getLedger(): Promise<Ledger> {
  const rows = await maturedRows();
  const counts: Record<Outcome, number> = { Suspicious: 0, "Likely legitimate": 0, "Needs review": 0 };
  const byBand: Ledger["byBand"] = (["High", "Medium", "Low"] as Band[]).map((b) => ({ band: b, n: 0, suspicious: 0 }));
  let total = 0;
  states.forEach((state, id) => {
    const rev = reviewOf(state);
    if (!rev) return;
    counts[rev.outcome]++;
    total++;
    const row = rows.find((r) => r.id === id);
    if (!row) return;
    const bb = byBand.find((x) => x.band === band(row.score));
    if (!bb) return;
    bb.n++;
    if (rev.outcome === "Suspicious") bb.suspicious++;
  });
  return { total, counts, byBand };
}

const DRIFT_FEATURE_MAP: Record<"amount" | "frequency" | "alertRate", string> = {
  amount: "amount",
  frequency: "orig_sent_24h",
  alertRate: "score",
};
const DRIFT_UNITS: Record<"amount" | "frequency" | "alertRate", string> = {
  amount: "amount",
  frequency: "tx per account per day",
  alertRate: "alert rate %",
};

function pickPair(report: DriftResponse, feature: "amount" | "frequency" | "alertRate", split: number): DriftPair {
  const wanted = DRIFT_FEATURE_MAP[feature];
  const targetStart = split < 450 ? report.windows[0]?.a[0] : report.windows[1]?.a[0];
  const inWindow = report.pairwise.filter((p) => p.windowA.start === targetStart);
  return inWindow.find((p) => p.feature === wanted)
    ?? inWindow.find((p) => p.feature === "score")
    ?? report.pairwise[0];
}

export async function getDrift(feature: "amount" | "frequency" | "alertRate", split = 400): Promise<DriftResult> {
  const report = await getDriftData();
  const pair = pickPair(report, feature, split);
  if (!pair) throw new Error("drift.json contains no pairwise drift records.");
  const maxStep = report.alertRateByDay.reduce((m, d) => Math.max(m, d.stepEnd), pair.windowB.end);
  const cutoff = report.alertRateByDay.reduce(
    (m, d) => (d.labelsMatured ? Math.max(m, d.stepEnd) : m), 0,
  );
  const bins: DriftBin[] = pair.bins;
  const trend = feature === "alertRate"
    ? report.alertRateByDay.map((d) => ({ step: d.stepEnd, value: Math.round(d.alertRate * 100 * 1000) / 1000 }))
    : [];
  const status: DriftDecision = pair.status;
  return {
    feature, unit: DRIFT_UNITS[feature], split, cutoff, maxStep, bins, trend,
    psi: pair.psi, ks: pair.ks, status,
    labelsMaturedA: pair.windowA.end <= cutoff, labelsMaturedB: pair.windowB.end <= cutoff,
  };
}

export async function resetDemo(): Promise<void> {
  const data = await getAlertsData();
  threshold = data.threshold;
  states.clear();
  audit.length = 0;
}
