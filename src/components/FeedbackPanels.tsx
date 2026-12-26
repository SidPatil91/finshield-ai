import { useEffect, useState } from "react";
import type { Alert, AlertState, AuditEntry, Outcome, Role } from "../types";
import { assertNever } from "../types";
import { downloadLedgerCsv, stateSummary, type NewLedgerInput } from "../hooks/useLedger";
import type { LedgerRecord, LedgerSummary } from "../types";
import { BandChip, EmptyState, H, Pill } from "./ui";

const OUTCOMES: Outcome[] = ["Suspicious", "Likely legitimate", "Needs review"];
const ROLES: Role[] = ["Investigator", "Model-risk reviewer"];
const STATUSES: AlertState["status"][] = ["open", "investigating", "resolved"];

const STATUS_LABEL: Record<AlertState["status"], string> = {
  open: "Open",
  investigating: "Investigating",
  resolved: "Resolved",
};

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function outcomeTone(outcome: Outcome | null) {
  if (outcome === "Suspicious") return "amber" as const;
  if (outcome === "Likely legitimate") return "teal" as const;
  return "soft" as const;
}

export function ReviewerOutcomeForm({
  alerts,
  latestByAlert,
  correctionTarget,
  onClearCorrection,
  onSubmit,
}: {
  alerts: Alert[];
  latestByAlert: Map<string, LedgerRecord>;
  correctionTarget: LedgerRecord | null;
  onClearCorrection: () => void;
  onSubmit: (input: NewLedgerInput) => void;
}) {
  const [alertId, setAlertId] = useState(alerts[0]?.id ?? "");
  const [status, setStatus] = useState<AlertState["status"]>("resolved");
  const [outcome, setOutcome] = useState<Outcome>("Suspicious");
  const [note, setNote] = useState("");
  const [role, setRole] = useState<Role>("Investigator");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!alerts.some((a) => a.id === alertId)) setAlertId(alerts[0]?.id ?? "");
  }, [alerts, alertId]);

  useEffect(() => {
    if (!correctionTarget) return;
    setAlertId(correctionTarget.alertId);
    setStatus("resolved");
    setOutcome(correctionTarget.state.status === "resolved" ? correctionTarget.state.outcome : "Suspicious");
    setNote("");
    setRole(correctionTarget.role);
    setError("");
  }, [correctionTarget]);

  if (alerts.length === 0) {
    return (
      <div className="card p-4">
        <H n={1}>Record reviewer outcome</H>
        <p className="text-[14px] text-slate">
          No alert rows are available from alerts.json at the current threshold. Reset the demo or lower the threshold through Trust Gate to record outcomes.
        </p>
      </div>
    );
  }

  const selectedAlert = alerts.find((a) => a.id === alertId) ?? alerts[0];
  const latest = latestByAlert.get(selectedAlert.id) ?? null;
  const supersedesId = correctionTarget?.id ?? latest?.id ?? null;

  const buildState = (at: string): AlertState => {
    switch (status) {
      case "open":
        return { status: "open" };
      case "investigating":
        return { status: "investigating", openedAt: at, by: role };
      case "resolved":
        return { status: "resolved", outcome, note: note.trim(), at, by: role };
      default:
        return assertNever(status);
    }
  };

  const submit = () => {
    if (!alertId) {
      setError("Choose an alert before saving.");
      return;
    }
    if (status === "resolved" && note.trim().length < 3) {
      setError("Add a short reviewer note (at least 3 characters) before resolving the outcome.");
      return;
    }
    const at = new Date().toISOString();
    const state = buildState(at);
    onSubmit({
      alertId: selectedAlert.id,
      band: selectedAlert.band,
      role,
      state,
      note: note.trim(),
      supersedes: supersedesId ?? undefined,
    });
    setError("");
    setNote("");
    onClearCorrection();
  };

  return (
    <form
      className="card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <H n={1} right={<Pill tone="outline">Human decision</Pill>}>Record reviewer outcome</H>
      <div className="grid grid-cols-[1.2fr_1fr] gap-3">
        <label className="flex flex-col gap-1 text-[13px] font-bold text-slate">
          Alert
          <select
            value={alertId}
            onChange={(e) => {
              setAlertId(e.target.value);
              onClearCorrection();
              setError("");
            }}
            className="rounded-lg border border-[#CFE0EC] bg-white px-3 py-2 text-[14.5px] font-normal text-navy focus:border-teal focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal"
          >
            {alerts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.id} · {a.type} · risk {a.riskScore.toFixed(2)} · {a.band}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[13px] font-bold text-slate">
          Reviewer role
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
            className="rounded-lg border border-[#CFE0EC] bg-white px-3 py-2 text-[14.5px] font-normal text-navy focus:border-teal focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </label>
      </div>

      <fieldset className="mt-3">
        <legend className="mb-1.5 text-[13px] font-bold text-slate">Alert state</legend>
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={status === s}
              onClick={() => {
                setStatus(s);
                setError("");
              }}
              className={`rounded-full border px-4 py-1.5 text-[13.5px] font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal ${
                status === s ? "border-navy bg-navy text-white" : "border-teal text-teal hover:bg-mist"
              }`}
            >
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[12.5px] text-slate tabular-nums">
          Current state for {selectedAlert.id}: <b>{latest ? stateSummary(latest.state) : "Not yet recorded"}</b>
          {latest ? ` · ${formatTime(latest.at)} · ${latest.role}` : ""}
          {latest?.simulated ? " · simulated seed" : ""}
        </p>
      </fieldset>

      {status === "resolved" && (
        <fieldset className="mt-3">
          <legend className="mb-1.5 text-[13px] font-bold text-slate">Outcome</legend>
          <div className="flex flex-wrap gap-2">
            {OUTCOMES.map((o) => (
              <button
                key={o}
                type="button"
                aria-pressed={outcome === o}
                onClick={() => setOutcome(o)}
                className={`rounded-full border px-4 py-1.5 text-[13.5px] font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal ${
                  outcome === o ? "border-navy bg-navy text-white" : "border-teal text-teal hover:bg-mist"
                }`}
              >
                {o}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <label className="mt-3 flex flex-col gap-1 text-[13px] font-bold text-slate">
        {status === "resolved" ? "Reviewer note (required)" : "Reviewer note (optional)"}
        <textarea
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setError("");
          }}
          rows={2}
          placeholder="What evidence supports this state?"
          className="resize-none rounded-lg border border-[#CFE0EC] px-3 py-2 text-[14.5px] font-normal text-navy focus:border-teal focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal"
        />
      </label>

      {supersedesId && (
        <p className="mt-2 rounded-lg bg-ice px-3 py-2 text-[13px] leading-snug text-slate">
          Append-only: saving adds a new entry that supersedes <b className="text-navy">{supersedesId}</b>.
          {correctionTarget ? " Correction mode is on." : " Older entries stay in the ledger."}
          {correctionTarget && (
            <button
              type="button"
              onClick={onClearCorrection}
              className="ml-2 font-bold text-teal underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            >
              Cancel correction
            </button>
          )}
        </p>
      )}

      {error && (
        <p role="alert" className="mt-2 rounded-lg border border-[#C8472F]/40 bg-[#C8472F]/10 px-3 py-2 text-[13.5px] font-bold text-[#8E2F1E]">
          {error}
        </p>
      )}

      <div className="mt-3 flex items-center gap-3">
        <button
          type="submit"
          className="rounded-xl bg-teal px-5 py-2.5 text-[14.5px] font-bold text-white transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
        >
          Save to ledger
        </button>
        <span className="text-[12.5px] text-slate">Entries are append-only and stored in this browser.</span>
      </div>
    </form>
  );
}

export function LedgerOverviewPanel({
  summary,
  entries,
  onLoadSimulated,
  onExportNote,
}: {
  summary: LedgerSummary;
  entries: LedgerRecord[];
  onLoadSimulated: () => void;
  onExportNote: (message: string) => void;
}) {
  const [note, setNote] = useState("");
  const exportCsv = () => {
    downloadLedgerCsv([...entries].reverse());
    const message = entries.length === 0 ? "Exported header-only ledger CSV." : `Exported ${entries.length} ledger entries to CSV.`;
    setNote(message);
    onExportNote(message);
  };
  return (
    <div className="card p-4">
      <H
        n={2}
        right={
          <span className="text-[13px] font-normal text-slate tabular-nums">
            {summary.resolved} resolved of {summary.total} tracked
          </span>
        }
      >
        Review ledger
      </H>
      <div className="grid grid-cols-3 gap-2">
        {OUTCOMES.map((o) => (
          <div key={o} className="rounded-xl border border-[#E3EDF4] bg-mist/60 px-3 py-2">
            <div className="text-[12px] font-bold uppercase tracking-wide text-slate">{o}</div>
            <div className="text-[22px] font-bold leading-tight tabular-nums">{summary.counts[o]}</div>
          </div>
        ))}
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex items-baseline justify-between">
          <h3 className="text-[14px] font-bold text-navy">Precision by risk band</h3>
          <span className="text-[12px] text-slate">Suspicious outcomes ÷ resolved cases</span>
        </div>
        {summary.byBand.map((b) => {
          const pct = b.n > 0 ? Math.round((b.suspicious / b.n) * 100) : null;
          return (
            <div key={b.band} className="mb-3">
              <div className="mb-1 flex items-center justify-between gap-2">
                <BandChip b={b.band} />
                <span className="text-[14px] font-bold tabular-nums">
                  {pct === null ? "n/a" : `${pct}%`}{" "}
                  <span className="font-normal text-slate">
                    ({b.suspicious} suspicious / {b.n} resolved)
                  </span>
                </span>
              </div>
              <div
                className="h-2.5 rounded-full bg-mist"
                role="img"
                aria-label={`${b.band} band: ${pct === null ? "no resolved cases" : `${pct} percent suspicious, ${b.suspicious} of ${b.n} resolved`}`}
              >
                <div
                  className="h-2.5 rounded-full bg-teal transition-all duration-700"
                  style={{ width: `${pct ?? 0}%` }}
                />
              </div>
            </div>
          );
        })}
        <p className="text-[12px] leading-snug text-slate">
          Counted from the latest ledger entry per alert (resolved outcomes only). Small samples are indicative, not a model metric.
        </p>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={exportCsv}
          className="rounded-xl bg-navy px-4 py-2 text-[13.5px] font-bold text-white transition hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
        >
          Export ledger CSV
        </button>
        <button
          type="button"
          onClick={onLoadSimulated}
          className="rounded-xl border-2 border-navy px-4 py-1.5 text-[13.5px] font-bold text-navy transition hover:bg-mist focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
        >
          Reset to simulated outcomes
        </button>
        <span className="text-[12px] text-slate">Seeded entries are labelled simulated.</span>
      </div>
      <p className="mt-2 text-[12.5px] text-slate" aria-live="polite">{note}</p>
    </div>
  );
}

export function LedgerTablePanel({
  entries,
  onCorrect,
}: {
  entries: LedgerRecord[];
  onCorrect: (record: LedgerRecord) => void;
}) {
  const newestFirst = [...entries].reverse();
  return (
    <div className="card flex min-h-0 flex-col p-4">
      <H right={<span className="text-[12.5px] font-normal text-slate">newest first · read-only</span>}>
        Append-only ledger
      </H>
      {newestFirst.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#CFE0EC] bg-mist/40 p-4">
          <p className="text-[14.5px] font-bold text-navy">No reviewer outcomes recorded yet</p>
          <p className="mt-1 text-[13.5px] leading-snug text-slate">
            Record an outcome above, or use “Reset to simulated outcomes” to load clearly labelled simulated reviewer entries.
          </p>
        </div>
      ) : (
        <div className="max-h-[310px] min-h-0 overflow-auto rounded-lg border border-[#E3EDF4]">
          <table className="w-full text-left text-[13.5px]">
            <thead className="sticky top-0 bg-mist text-[11.5px] uppercase tracking-wider text-slate">
              <tr>
                <th scope="col" className="px-3 py-2">When / entry</th>
                <th scope="col" className="px-3 py-2">Role</th>
                <th scope="col" className="px-3 py-2">Alert</th>
                <th scope="col" className="px-3 py-2">AlertState</th>
                <th scope="col" className="px-3 py-2">Note</th>
                <th scope="col" className="px-3 py-2">Supersedes</th>
                <th scope="col" className="px-3 py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {newestFirst.map((record) => {
                const outcome = record.state.status === "resolved" ? record.state.outcome : null;
                return (
                  <tr key={record.id} className="border-t border-[#E3EDF4] align-top">
                    <td className="px-3 py-2 tabular-nums">
                      <div className="font-bold text-navy">{formatTime(record.at)}</div>
                      <div className="text-[11.5px] text-slate">{record.id}</div>
                      {record.simulated && <Pill tone="amberOutline">Simulated</Pill>}
                    </td>
                    <td className="px-3 py-2">{record.role}</td>
                    <td className="px-3 py-2">
                      <div className="font-bold text-teal tabular-nums">{record.alertId}</div>
                      <BandChip b={record.band} />
                    </td>
                    <td className="px-3 py-2">
                      <Pill tone={outcome ? outcomeTone(outcome) : "outline"}>{stateSummary(record.state)}</Pill>
                      {record.state.status === "resolved" && (
                        <div className="mt-1 text-[11.5px] text-slate tabular-nums">{formatTime(record.state.at)}</div>
                      )}
                    </td>
                    <td className="max-w-[240px] px-3 py-2 text-slate">{record.note || "No note"}</td>
                    <td className="px-3 py-2 text-[12.5px] tabular-nums text-slate">{record.supersedes ?? "—"}</td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => onCorrect(record)}
                        className="min-h-[28px] rounded-lg border border-teal px-2.5 py-1 text-[12.5px] font-bold text-teal transition hover:bg-mist focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                      >
                        Correct
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-[12px] leading-snug text-slate">
        Entries are never edited or deleted. “Correct” starts a new entry that supersedes the earlier one. Simulated entries are seeded for demo purposes and are not real reviewer decisions.
      </p>
    </div>
  );
}

export function PersistentAuditLogPanel({ log }: { log: AuditEntry[] }) {
  const newestFirst = [...log].reverse();
  return (
    <div className="card flex max-h-[230px] min-h-0 flex-col overflow-hidden p-4">
      <H right={<span className="text-[12.5px] font-normal text-slate">persisted locally</span>}>Audit log</H>
      {newestFirst.length === 0 ? (
        <p className="text-[14px] text-slate">
          No decisions yet. Trust Gate approvals, rejections and reviewer outcomes are recorded here.
        </p>
      ) : (
        <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto rounded-lg pr-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal" tabIndex={0} role="region" aria-label="Audit log entries">
          {newestFirst.map((e, i) => {
            const simulated = e.text.startsWith("Simulated");
            return (
              <li key={`${e.at}-${i}`} className="fade-up flex gap-3 rounded-xl bg-mist px-3 py-2 text-[13.5px]">
                <b className="shrink-0 text-teal tabular-nums">{e.at}</b>
                <span>
                  <b>{e.role}:</b> {e.text}
                  {simulated && <span className="ml-2"><Pill tone="amberOutline">Simulated</Pill></span>}
                  {e.supersedes && <span className="ml-2 text-[12px] text-slate tabular-nums">supersedes {e.supersedes}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function LedgerEmptyHint({ onLoadSimulated }: { onLoadSimulated: () => void }) {
  return (
    <EmptyState
      title="Ledger is empty"
      message="Record a reviewer outcome or load clearly labelled simulated outcomes to explore the ledger and precision by risk band."
      actionLabel="Load simulated outcomes"
      onAction={onLoadSimulated}
    />
  );
}
