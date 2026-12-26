import { useCallback, useMemo, useState } from "react";
import * as api from "../api";
import type {
  Alert, AlertState, AuditEntry, Band, LedgerRecord, LedgerSummary, Outcome, Role,
} from "../types";
import { assertNever, ledgerOutcome } from "../types";

const LEDGER_KEY = "finshield.ledger.v1";
const AUDIT_KEY = "finshield.audit.v1";
const BANDS: Band[] = ["High", "Medium", "Low"];

function storageAvailable(): boolean {
  try {
    return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isLedgerRecord(value: unknown): value is LedgerRecord {
  if (!isRecord(value)) return false;
  const state = value.state;
  return (
    typeof value.id === "string" &&
    typeof value.at === "string" &&
    typeof value.role === "string" &&
    typeof value.alertId === "string" &&
    typeof value.band === "string" &&
    typeof value.note === "string" &&
    typeof value.simulated === "boolean" &&
    isRecord(state) &&
    typeof state.status === "string"
  );
}

function isAuditEntry(value: unknown): value is AuditEntry {
  return (
    isRecord(value) &&
    typeof value.at === "string" &&
    typeof value.role === "string" &&
    typeof value.text === "string"
  );
}

function readArray<T>(key: string, guard: (value: unknown) => value is T): T[] {
  if (!storageAvailable()) return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(guard);
  } catch {
    return [];
  }
}

function writeArray<T>(key: string, value: T[]): boolean {
  if (!storageAvailable()) return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const readLedger = (): LedgerRecord[] => readArray(LEDGER_KEY, isLedgerRecord);
const readAudit = (): AuditEntry[] => readArray(AUDIT_KEY, isAuditEntry);

function entryId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function summarize(entries: LedgerRecord[]): LedgerSummary {
  // Latest entry per alert defines the current state; older entries stay visible as history.
  const latest = new Map<string, LedgerRecord>();
  entries.forEach((entry) => latest.set(entry.alertId, entry));
  const counts: Record<Outcome, number> = { Suspicious: 0, "Likely legitimate": 0, "Needs review": 0 };
  const byBand: LedgerSummary["byBand"] = BANDS.map((band) => ({ band, n: 0, suspicious: 0 }));
  let total = 0;
  let resolved = 0;
  latest.forEach((entry) => {
    total++;
    const outcome = ledgerOutcome(entry);
    if (!outcome) return;
    resolved++;
    counts[outcome]++;
    const bandRow = byBand.find((b) => b.band === entry.band);
    if (!bandRow) return;
    bandRow.n++;
    if (outcome === "Suspicious") bandRow.suspicious++;
  });
  return { total, resolved, counts, byBand };
}

export function stateSummary(state: AlertState): string {
  switch (state.status) {
    case "open":
      return "Open";
    case "investigating":
      return `Investigating · ${state.by}`;
    case "resolved":
      return `Resolved · ${state.outcome}`;
    default:
      return assertNever(state);
  }
}

export interface NewLedgerInput {
  alertId: string;
  band: Band;
  role: Role;
  state: AlertState;
  note: string;
  simulated?: boolean;
  supersedes?: string;
}

function csvCell(value: string | number | boolean): string {
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildLedgerCsv(entries: LedgerRecord[]): string {
  const header = [
    "entry_id", "at", "role", "alert_id", "band", "status", "outcome", "note",
    "simulated", "supersedes",
  ];
  const lines = entries.map((entry) => {
    const outcome = ledgerOutcome(entry);
    return [
      entry.id, entry.at, entry.role, entry.alertId, entry.band, entry.state.status,
      outcome ?? "", entry.note, entry.simulated ? "yes" : "no", entry.supersedes ?? "",
    ].map(csvCell).join(",");
  });
  return [header.join(","), ...lines].join("\r\n");
}

export function downloadLedgerCsv(entries: LedgerRecord[]): void {
  const blob = new Blob(["\uFEFF" + buildLedgerCsv(entries)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `finshield-ledger-${entries.length}-entries.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function simulatedSeed(alerts: Alert[]): { records: LedgerRecord[]; audit: AuditEntry[] } {
  const picks = alerts.slice(0, 6);
  const base = Date.now() - (picks.length + 2) * 10 * 60 * 1000;
  const records: LedgerRecord[] = [];
  picks.forEach((alert, i) => {
    const at = new Date(base + i * 10 * 60 * 1000).toISOString();
    const role: Role = i % 2 === 0 ? "Investigator" : "Model-risk reviewer";
    if (i === 4) {
      records.push({
        id: `SIM-${i + 1}`, at, role, alertId: alert.id, band: alert.band,
        state: { status: "investigating", openedAt: at, by: role },
        note: "Simulated: opened for investigation; awaiting evidence.", simulated: true,
      });
      return;
    }
    if (i === 5) {
      records.push({
        id: `SIM-${i + 1}`, at, role, alertId: alert.id, band: alert.band,
        state: { status: "open" },
        note: "Simulated: queued for review.", simulated: true,
      });
      return;
    }
    const outcomes: Outcome[] = ["Needs review", "Likely legitimate", "Suspicious", "Likely legitimate"];
    const outcome = outcomes[i] ?? "Needs review";
    records.push({
      id: `SIM-${i + 1}`, at, role, alertId: alert.id, band: alert.band,
      state: { status: "resolved", outcome, note: `Simulated reviewer note: ${outcome.toLowerCase()}.`, at, by: role },
      note: `Simulated reviewer note: ${outcome.toLowerCase()}.`, simulated: true,
    });
  });
  if (picks.length > 0) {
    const first = picks[0];
    const at = new Date(base + (picks.length + 1) * 10 * 60 * 1000).toISOString();
    records.push({
      id: "SIM-CORRECTION-1", at, role: "Model-risk reviewer", alertId: first.id, band: first.band,
      state: { status: "resolved", outcome: "Suspicious", note: "Simulated correction: linked account confirms suspicious pattern.", at, by: "Model-risk reviewer" },
      note: "Simulated correction: linked account confirms suspicious pattern.",
      simulated: true, supersedes: records[0]?.id,
    });
  }
  const audit: AuditEntry[] = records.map((record) => ({
    at: record.at,
    role: record.role,
    text: `Simulated reviewer outcome: ${record.alertId} marked ${stateSummary(record.state)}${record.supersedes ? ` (supersedes ${record.supersedes})` : ""}`,
    ...(record.supersedes ? { supersedes: record.supersedes } : {}),
  }));
  return { records, audit };
}

export function useLedger() {
  const [entries, setEntries] = useState<LedgerRecord[]>(readLedger);
  const [auditLog, setAuditLog] = useState<AuditEntry[]>(readAudit);
  const [storageNote, setStorageNote] = useState("");

  const appendEntry = useCallback((input: NewLedgerInput): LedgerRecord => {
    const record: LedgerRecord = {
      id: entryId("L"),
      at: new Date().toISOString(),
      role: input.role,
      alertId: input.alertId,
      band: input.band,
      state: input.state,
      note: input.note.trim(),
      simulated: input.simulated ?? false,
      ...(input.supersedes ? { supersedes: input.supersedes } : {}),
    };
    setEntries((prev) => {
      const next = [...prev, record];
      const ok = writeArray(LEDGER_KEY, next);
      if (!ok) setStorageNote("Browser storage is unavailable, so entries stay in memory for this session only.");
      return next;
    });
    return record;
  }, []);

  const appendAudit = useCallback((entry: AuditEntry) => {
    setAuditLog((prev) => {
      const next = [...prev, entry];
      const ok = writeArray(AUDIT_KEY, next);
      if (!ok) setStorageNote("Browser storage is unavailable, so the audit log stays in memory for this session only.");
      return next;
    });
  }, []);

  const resetToSimulated = useCallback(async (): Promise<number> => {
    const alerts = await api.getAlerts();
    const seed = simulatedSeed(alerts);
    setEntries(seed.records);
    setAuditLog(seed.audit);
    const okLedger = writeArray(LEDGER_KEY, seed.records);
    const okAudit = writeArray(AUDIT_KEY, seed.audit);
    setStorageNote(okLedger && okAudit ? "" : "Browser storage is unavailable, so simulated entries stay in memory for this session only.");
    return seed.records.length;
  }, []);

  const latestByAlert = useMemo(() => {
    const map = new Map<string, LedgerRecord>();
    entries.forEach((entry) => map.set(entry.alertId, entry));
    return map;
  }, [entries]);

  const summary = useMemo(() => summarize(entries), [entries]);

  return {
    entries,
    auditLog,
    summary,
    latestByAlert,
    storageNote,
    appendEntry,
    appendAudit,
    resetToSimulated,
  };
}
