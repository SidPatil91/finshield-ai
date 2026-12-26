// Single data gateway. Replace function bodies with fetch() calls to the FastAPI server later.
import type { Alert, AuditEntry, Band, CaseDetail, CurvePoint, DriftResult, Ledger, Outcome, Replay, EventRow } from "./types";
import { rows, series, seedReviews, CUTOFF } from "./mockData";

const DEFAULT_T = 0.7;
let threshold = DEFAULT_T;
let reviews: Record<string, { outcome: Outcome; note: string }> = { ...seedReviews };
let audit: AuditEntry[] = [];
const band = (s: number): Band => (s >= 0.85 ? "High" : s >= 0.7 ? "Medium" : "Low");
const toAlert = (r: (typeof rows)[number]): Alert => ({ id: r.id, step: r.step, type: r.type, amount: r.amount, riskScore: r.riskScore, band: band(r.riskScore), status: reviews[r.id] ? "Reviewed" : "New" });
const now = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export async function getAlerts(): Promise<Alert[]> {
  return rows.filter((r) => r.riskScore >= threshold || reviews[r.id]).sort((a, b) => b.riskScore - a.riskScore).map(toAlert);
}
export async function getThreshold() { return threshold; }
export async function getCase(id: string): Promise<CaseDetail> {
  const r = rows.find((x) => x.id === id)!; const a = toAlert(r);
  const rtext = [r.type === "CASH_OUT" ? "Cash-out follows a transfer into the same account within 2 steps" : "Transfer moves most of the sender's usual balance in one step", r.amount > 60000 ? "Amount is far above this sender's typical range" : "Amount sits close to a round-number pattern", "Recipient account first seen in the last 24 steps"];
  const w0 = 38 + (r.step % 9), w1 = 27 + (r.step % 6), reasons = [{ text: rtext[0], weight: w0 }, { text: rtext[1], weight: w1 }, { text: rtext[2], weight: 100 - w0 - w1 }];
  const k = r.step * 7;
  const links = [
    { id: `C-${1000 + (k % 900)}`, kind: "account" as const, label: "same recipient", strength: "strong" as const },
    { id: `C-${2000 + (k % 700)}`, kind: "account" as const, label: "paid within 2 steps", strength: "weak" as const },
    { id: `D-${10 + (k % 80)}`, kind: "device" as const, label: "same device", strength: "strong" as const },
    { id: `M-${100 + (k % 60)}`, kind: "merchant" as const, label: "shared merchant", strength: "weak" as const },
  ];
  const hop2 = [0, 2, 3].map((i, j) => ({ parent: links[i].id, id: `${["C", "D", "M"][j]}-${300 + ((k + j * 31) % 600)}`, kind: (["account", "device", "merchant"] as const)[j], label: ["also paid by", "also used by", "also pays"][j] }));
  const events: EventRow[] = [-6, -4, -2, 0, 1, 3].map((d, i) => ({ step: r.step + d, type: i % 3 === 1 ? "CASH_IN" : i === 4 ? "CASH_OUT" : "TRANSFER", amount: d === 0 ? r.amount : Math.round(r.amount * (0.2 + (i * 0.13) % 0.7)), from: i % 2 ? links[0].id : "C-SENDER", to: d === 0 ? links[0].id : links[(i % 3) + 1].id, flagged: d === 0 }));
  return { alert: a, reasons, links, hop2, events, review: reviews[id] };
}
export async function saveOutcome(id: string, outcome: Outcome, note: string) { reviews[id] = { outcome, note }; }

function psiKs(A: number[], B: number[], nb: number) {
  const s = [...A].sort((x, y) => x - y);
  const edges = Array.from({ length: nb - 1 }, (_, i) => s[Math.floor(((i + 1) / nb) * s.length)]);
  const hist = (v: number[]) => { const c = Array(nb).fill(0); v.forEach((x) => { let b = 0; while (b < nb - 1 && x > edges[b]) b++; c[b]++; }); return c.map((n) => Math.max(n / v.length, 0.001)); };
  const ha = hist(A), hb = hist(B);
  const psi = ha.reduce((t, p, i) => t + (hb[i] - p) * Math.log(hb[i] / p), 0);
  let ks = 0; const all = [...A, ...B].sort((x, y) => x - y);
  all.forEach((x) => { const ca = A.filter((v) => v <= x).length / A.length, cb = B.filter((v) => v <= x).length / B.length; ks = Math.max(ks, Math.abs(ca - cb)); });
  return { psi, ks, ha, hb };
}
export async function getDrift(feature: "amount" | "frequency" | "alertRate", split = 400): Promise<DriftResult> {
  const sm = series[feature]; const nb = feature === "alertRate" ? 4 : 8;
  const A = sm.pts.filter((p) => p.step <= split).map((p) => p.v), B = sm.pts.filter((p) => p.step > split).map((p) => p.v);
  const { psi, ks, ha, hb } = psiKs(A, B, nb);
  const med = (v: number[]) => { const s = [...v].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  const trend = Array.from({ length: 12 }, (_, i) => { const lo = i * 62, hi = (i + 1) * 62; return { step: hi, value: Math.round(med(sm.pts.filter((p) => p.step > lo && p.step <= hi).map((p) => p.v)) * 100) / 100 }; });
  return { feature, unit: sm.unit, split, cutoff: CUTOFF, maxStep: 744, bins: ha.map((p, i) => ({ bin: `Q${i + 1}`, A: Math.round(p * 1000) / 10, B: Math.round(hb[i] * 1000) / 10 })), trend, psi: Math.round(psi * 100) / 100, ks: Math.round(ks * 100) / 100, status: psi > 0.2 || ks > 0.2 ? "Review recommended" : "No action", labelsMaturedA: split <= CUTOFF, labelsMaturedB: false };
}
export async function getScores(): Promise<number[]> { return rows.map((r) => r.riskScore); }
export async function getCurve(): Promise<CurvePoint[]> { return Array.from({ length: 10 }, (_, i) => { const t = Math.round((0.5 + i * 0.05) * 100) / 100; return { t, ...counts(t) }; }); }
const matured = () => rows.filter((r) => r.label !== null);
const counts = (t: number) => { const al = matured().filter((r) => r.riskScore >= t); const caught = al.filter((r) => r.label).length; return { alerts: al.length, caught, falseAlerts: al.length - caught }; };
export async function replayThreshold(t: number): Promise<Replay> {
  return { threshold: t, current: threshold, before: counts(threshold), after: counts(t), n: matured().length, totalFraud: matured().filter((r) => r.label).length };
}
export async function approveThreshold(t: number) { audit.unshift({ at: now(), role: "Model-risk reviewer", text: `Threshold changed from ${threshold.toFixed(2)} to ${t.toFixed(2)} after replay review` }); threshold = t; }
export async function rejectThreshold(t: number) { audit.unshift({ at: now(), role: "Model-risk reviewer", text: `Proposed threshold ${t.toFixed(2)} rejected, ${threshold.toFixed(2)} kept` }); }
export async function getAuditLog() { return audit; }
export async function getLedger(): Promise<Ledger> {
  const counts: Record<Outcome, number> = { Suspicious: 0, "Likely legitimate": 0, "Needs review": 0 };
  const byBand: Ledger["byBand"] = (["High", "Medium", "Low"] as Band[]).map((b) => ({ band: b, n: 0, suspicious: 0 }));
  Object.entries(reviews).forEach(([id, rv]) => { counts[rv.outcome]++; const r = rows.find((x) => x.id === id)!; const bb = byBand.find((x) => x.band === band(r.riskScore))!; bb.n++; if (rv.outcome === "Suspicious") bb.suspicious++; });
  return { total: Object.keys(reviews).length, counts, byBand };
}
export async function resetDemo() { threshold = DEFAULT_T; reviews = { ...seedReviews }; audit = [];  }
