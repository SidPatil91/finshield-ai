export type Band = "High" | "Medium" | "Low";
export type Outcome = "Suspicious" | "Likely legitimate" | "Needs review";
export interface Alert { id: string; step: number; type: "TRANSFER" | "CASH_OUT"; amount: number; riskScore: number; band: Band; status: "New" | "Reviewed" }
export interface Link { id: string; kind: "account" | "device" | "merchant"; label: string; strength: "strong" | "weak" }
export interface EventRow { step: number; type: string; amount: number; from: string; to: string; flagged?: boolean }
export interface Hop2 { parent: string; id: string; kind: "account" | "device" | "merchant"; label: string }
export interface CaseDetail { alert: Alert; reasons: { text: string; weight: number }[]; links: Link[]; hop2: Hop2[]; events: EventRow[]; review?: { outcome: Outcome; note: string } }
export interface DriftResult { feature: string; unit: string; split: number; cutoff: number; maxStep: number; bins: { bin: string; A: number; B: number }[]; trend: { step: number; value: number }[]; psi: number; ks: number; status: "Review recommended" | "No action"; labelsMaturedA: boolean; labelsMaturedB: boolean }
export interface CurvePoint { t: number; alerts: number; caught: number; falseAlerts: number }
export interface Counts { alerts: number; caught: number; falseAlerts: number }
export interface Replay { threshold: number; current: number; before: Counts; after: Counts; n: number; totalFraud: number }
export interface Ledger { total: number; counts: Record<Outcome, number>; byBand: { band: Band; n: number; suspicious: number }[] }
export interface AuditEntry { at: string; role: string; text: string }
