import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Resource } from "../hooks/useResource";
import type {
  ChallengerRow, ChallengerTable, ReviewedReplay,
} from "../hooks/useGate";
import type { Replay, Role } from "../types";
import { Delta } from "./Delta";
import { H, Pill } from "./ui";

const ROLES: Role[] = ["Investigator", "Model-risk reviewer"];

const int = (n: number) => n.toLocaleString("en-IN");
const f3 = (n: number | null) => (n === null ? "n/a" : n.toFixed(3));
const f2 = (n: number) => n.toFixed(2);
const plural = (n: number, one: string, many = `${one}s`) => `${int(n)} ${Math.abs(n) === 1 ? one : many}`;

function outcomeTone(outcome: string): "amber" | "teal" | "soft" {
  if (outcome === "Suspicious") return "amber";
  if (outcome === "Likely legitimate") return "teal";
  return "soft";
}

function rationaleText(rp: Replay): string {
  const dAlerts = rp.after.alerts - rp.before.alerts;
  const dCaught = rp.after.caught - rp.before.caught;
  const dFalse = rp.after.falseAlerts - rp.before.falseAlerts;

  if (Math.abs(rp.threshold - rp.current) < 0.0001) {
    return `The proposed threshold matches the current threshold (${f2(rp.current)}), so the replay shows no change.`;
  }

  const direction = rp.threshold > rp.current ? "Raising" : "Lowering";
  const opening = `${direction} the threshold from ${f2(rp.current)} to ${f2(rp.threshold)}`;
  if (dAlerts === 0) {
    return `${opening} leaves the number of alerts (${int(rp.after.alerts)}) and labelled fraud caught (${int(rp.after.caught)}) unchanged in this replay.`;
  }

  const alertPart = dAlerts > 0
    ? `adds ${plural(dAlerts, "alert")} (${int(rp.before.alerts)} → ${int(rp.after.alerts)})`
    : `removes ${plural(-dAlerts, "alert")} (${int(rp.before.alerts)} → ${int(rp.after.alerts)})`;
  const caughtPart = dCaught > 0
    ? `catches ${plural(dCaught, "more labelled fraud case")} (${int(rp.before.caught)} → ${int(rp.after.caught)})`
    : dCaught < 0
      ? `misses ${plural(-dCaught, "more labelled fraud case")} (${int(rp.before.caught)} → ${int(rp.after.caught)})`
      : `catches the same ${plural(rp.after.caught, "labelled fraud case")}`;
  const falsePart = dFalse > 0
    ? `adds ${plural(dFalse, "false alert")} (${int(rp.before.falseAlerts)} → ${int(rp.after.falseAlerts)})`
    : dFalse < 0
      ? `removes ${plural(-dFalse, "false alert")} (${int(rp.before.falseAlerts)} → ${int(rp.after.falseAlerts)})`
      : `leaves false alerts at ${int(rp.after.falseAlerts)}`;

  return `${opening} ${alertPart}: it ${caughtPart} and ${falsePart} in this matured-label replay.`;
}

function Requirement({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className={`flex items-start gap-2 ${ok ? "text-teal" : "text-slate"}`}>
      <span
        aria-hidden="true"
        className={`mt-[1px] inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
          ok ? "bg-teal text-white" : "border border-[#9FB8CB] bg-white text-transparent"
        }`}
      >
        ✓
      </span>
      <span>
        <span className="sr-only">{ok ? "Met: " : "Not met: "}</span>
        {children}
      </span>
    </li>
  );
}

function ChallengerTablePanel({ table }: { table: ChallengerTable }) {
  const headingId = useId();
  const steps = table.testSteps
    ? `steps ${table.testSteps[0]}–${table.testSteps[1]}`
    : "the held-out test split";

  const cell = (row: ChallengerRow, value: string) => (
    <td className={`px-2.5 py-2 text-right tabular-nums ${row.available ? "" : "text-slate"}`}>
      {row.available ? value : "—"}
    </td>
  );

  return (
    <section aria-labelledby={headingId} className="mt-4">
      <div className="mb-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <h3 id={headingId} className="text-[14px] font-bold text-navy">
          Champion–challenger at the alert budget
        </h3>
        <span className="ml-auto text-[12px] font-bold text-slate tabular-nums">
          {table.budgetMatches && table.budgetK !== null
            ? `K = ${int(table.budgetK)} alerts`
            : "K unavailable or differs"}
        </span>
      </div>
      <div className="overflow-x-auto rounded-lg border border-[#E3EDF4] focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal" tabIndex={0} role="region" aria-label="Champion–challenger comparison table">
        <table className="w-full min-w-[540px] border-collapse text-left text-[12.5px]">
          <caption className="px-2.5 pt-2 text-left text-[12px] leading-snug text-slate">
            Held-out test {steps}; n = {int(table.testRows)} rows ({int(table.testFraud)} labelled fraud). Each model is read at its exported K-row alert budget from metrics.json.
          </caption>
          <thead className="bg-mist text-[11px] uppercase tracking-wider text-slate">
            <tr>
              <th scope="col" className="px-2.5 py-2 font-bold">Model</th>
              <th scope="col" className="px-2.5 py-2 text-right font-bold">K</th>
              <th scope="col" className="px-2.5 py-2 text-right font-bold">Precision@K</th>
              <th scope="col" className="px-2.5 py-2 text-right font-bold">Recall@K</th>
              <th scope="col" className="px-2.5 py-2 text-right font-bold">PR-AUC</th>
              <th scope="col" className="px-2.5 py-2 text-right font-bold">Alerts/day</th>
              <th scope="col" className="px-2.5 py-2 text-right font-bold">n</th>
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row) => (
              <tr key={row.slot} className="border-t border-[#E3EDF4] align-top">
                <th scope="row" className="px-2.5 py-2 font-normal">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-navy">{row.label}</span>
                    {row.slot === "main" && row.available && <Pill tone="outline">champion</Pill>}
                  </div>
                  <div className="text-[11.5px] leading-snug text-slate">
                    {row.available ? (
                      <>
                        <span className="font-bold">{row.modelName}</span>
                        {row.description ? ` · ${row.description}` : ""}
                      </>
                    ) : (
                      "Not exported in metrics.json."
                    )}
                  </div>
                </th>
                {cell(row, row.k === null ? "n/a" : int(row.k))}
                {cell(row, f3(row.precisionAtK))}
                {cell(row, f3(row.recallAtK))}
                {cell(row, f3(row.prAuc))}
                {cell(row, row.alertsPerDay === null ? "n/a" : row.alertsPerDay.toFixed(1))}
                {cell(row, row.testN === null ? "n/a" : int(row.testN))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!table.budgetMatches && (
        <p className="mt-1.5 rounded-lg border border-amber bg-amber/15 px-3 py-2 text-[12.5px] leading-snug text-navy">
          The exported K values differ or are missing, so these rows are not at the same alert budget. Compare only where K matches.
        </p>
      )}
      <p className="mt-1.5 text-[12px] leading-snug text-slate">
        The main model is the champion already in the queue. Logistic regression and rules are challengers; no challenger replaces the queue from this table.
      </p>
    </section>
  );
}

function ReviewedReplayPanel({
  reviewed,
  onRetry,
}: {
  reviewed: Resource<ReviewedReplay>;
  onRetry: () => void;
}) {
  const headingId = useId();

  if (reviewed.status === "loading") {
    return (
      <div className="mt-3 rounded-xl border border-[#E3EDF4] bg-mist/50 p-3" role="status" aria-live="polite">
        <h3 id={headingId} className="text-[14px] font-bold text-navy">Reviewed cases</h3>
        <p className="mt-1 text-[13px] text-slate">Loading the reviewed-case replay from the ledger and scored rows…</p>
      </div>
    );
  }

  if (reviewed.status === "error") {
    return (
      <div className="mt-3 rounded-xl border border-[#C8472F]/40 bg-[#C8472F]/10 p-3" role="alert">
        <h3 id={headingId} className="text-[14px] font-bold text-navy">Reviewed cases could not load</h3>
        <p className="mt-1 text-[13px] leading-snug text-slate">{reviewed.message}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 rounded-lg bg-navy px-3 py-1.5 text-[12.5px] font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
        >
          Retry reviewed-case replay
        </button>
      </div>
    );
  }

  const data = reviewed.data;
  if (data.n === 0) {
    return (
      <section aria-labelledby={headingId} className="mt-3 rounded-xl border border-dashed border-[#CFE0EC] bg-mist/40 p-3">
        <h3 id={headingId} className="text-[14px] font-bold text-navy">Reviewed cases · n = 0</h3>
        <p className="mt-1 text-[13px] leading-snug text-slate">
          {data.resolvedCount > 0
            ? `${plural(data.resolvedCount, "resolved ledger entry")} could not be matched to a scored row in alerts.json.`
            : "No resolved reviewer outcomes are recorded yet. Record an outcome in the ledger form or load simulated outcomes."}
        </p>
      </section>
    );
  }

  return (
    <section aria-labelledby={headingId} className="mt-3 rounded-xl border border-[#E3EDF4] bg-mist/40 p-3">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <h3 id={headingId} className="text-[14px] font-bold text-navy">Reviewed cases</h3>
        <span className="ml-auto text-[12px] font-bold text-slate tabular-nums">n = {int(data.n)} matched</span>
      </div>
      <p className="mt-1 text-[12px] leading-snug text-slate">
        Latest resolved ledger outcome per alert, matched to its scored row.
        {data.simulated > 0 ? ` ${plural(data.simulated, "entry", "entries")} simulated.` : ""}
        {data.excluded > 0 ? ` ${plural(data.excluded, "reviewed case")} not found in scored rows excluded.` : ""}
      </p>

      <div className="mt-2.5 grid grid-cols-3 gap-2">
        <div className="rounded-lg bg-white p-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate">Reviewed</div>
          <div className="mt-0.5 text-[22px] font-bold leading-none tabular-nums">{int(data.n)}</div>
          <div className="mt-1 text-[11.5px] text-slate">n matched</div>
        </div>
        <div className="rounded-lg bg-white p-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate">Flagged before → after</div>
          <div className="mt-0.5 text-[22px] font-bold leading-none tabular-nums">
            {int(data.before.alerted)} → {int(data.after.alerted)}
          </div>
          <div className="mt-1 text-[11.5px] text-slate">reviewed cases ≥ threshold</div>
        </div>
        <div className="rounded-lg bg-white p-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate">Suspicious flagged</div>
          <div className="mt-0.5 text-[22px] font-bold leading-none tabular-nums">
            {int(data.before.suspicious)} → {int(data.after.suspicious)}
          </div>
          <div className="mt-1 text-[11.5px] text-slate">outcome = Suspicious</div>
        </div>
      </div>

      <div className="mt-2.5 max-h-[190px] overflow-auto rounded-lg border border-[#E3EDF4] bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal" tabIndex={0} role="region" aria-label="Reviewed cases replay table">
        <table className="w-full border-collapse text-left text-[12.5px]">
          <caption className="sr-only">Reviewed cases with scores, recorded outcome and alert status before and after the proposed threshold</caption>
          <thead className="sticky top-0 bg-mist text-[11px] uppercase tracking-wider text-slate">
            <tr>
              <th scope="col" className="px-2.5 py-1.5 font-bold">Case</th>
              <th scope="col" className="px-2.5 py-1.5 font-bold">Recorded outcome</th>
              <th scope="col" className="px-2.5 py-1.5 text-right font-bold">Score</th>
              <th scope="col" className="px-2.5 py-1.5 text-center font-bold">Current</th>
              <th scope="col" className="px-2.5 py-1.5 text-center font-bold">Proposed</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {data.rows.map((row) => (
              <tr key={row.id} className="border-t border-[#E3EDF4]">
                <th scope="row" className="px-2.5 py-1.5 font-bold text-teal">
                  {row.id}
                  {row.simulated && <span className="ml-1.5 align-middle"><Pill tone="amberOutline">Simulated</Pill></span>}
                </th>
                <td className="px-2.5 py-1.5"><Pill tone={outcomeTone(row.outcome)}>{row.outcome}</Pill></td>
                <td className="px-2.5 py-1.5 text-right font-bold">{f2(row.score)}</td>
                <td className="px-2.5 py-1.5 text-center">{row.alertedBefore ? "Flagged" : "Below"}</td>
                <td className={`px-2.5 py-1.5 text-center font-bold ${row.alertedAfter ? "text-navy" : "text-slate"}`}>
                  {row.alertedAfter ? "Flagged" : "Below"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

type Decision = "approve" | "reject";

interface ConfirmDialogProps {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  busyLabel: string;
  busy: boolean;
  rejectStyle?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

function ConfirmDialog({
  title,
  children,
  confirmLabel,
  busyLabel,
  busy,
  rejectStyle,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const bodyId = useId();
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const node = panelRef.current;
    if (!node) return;

    const root = document.getElementById("root");
    const background = root?.firstElementChild instanceof HTMLElement ? root.firstElementChild : root;
    background?.setAttribute("inert", "");
    background?.setAttribute("aria-hidden", "true");

    const focusable = () =>
      Array.from(
        node.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.getAttribute("aria-hidden") !== "true");

    const items = focusable();
    (items[0] ?? node).focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        cancelRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const current = focusable();
      if (current.length === 0) {
        event.preventDefault();
        node.focus();
        return;
      }
      const first = current[0];
      const last = current[current.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      background?.removeAttribute("inert");
      background?.removeAttribute("aria-hidden");
      previous?.focus();
    };
  }, []);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        tabIndex={-1}
        className="max-h-[90vh] w-full max-w-[560px] overflow-y-auto rounded-2xl border border-[#CFE0EC] bg-white p-5 text-navy shadow-2xl"
      >
        <h2 id={titleId} className="text-[19px] font-bold leading-snug">{title}</h2>
        <div id={bodyId} className="mt-2.5 space-y-2.5 text-[14px] leading-snug text-navy">{children}</div>
        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-xl border-2 border-navy px-4 py-2 text-[14px] font-bold text-navy transition hover:bg-mist focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`rounded-xl px-4 py-2.5 text-[14px] font-bold text-white transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal disabled:cursor-not-allowed disabled:opacity-60 ${
              rejectStyle ? "bg-[#8E2F1E] hover:brightness-125" : "bg-navy hover:brightness-125"
            }`}
          >
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export interface TrustGatePanelProps {
  cur: number;
  t: number;
  onTChange: (t: number) => void;
  rp: Replay;
  challengers: ChallengerTable;
  reviewed: Resource<ReviewedReplay>;
  onRetryReviewed: () => void;
  role: Role;
  onRoleChange: (role: Role) => void;
  proposalKey: string;
  decided: boolean;
  onDecided: () => void;
  onApprove: (reason: string) => Promise<void>;
  onReject: (reason: string) => Promise<void>;
}

export function TrustGatePanel({
  cur,
  t,
  onTChange,
  rp,
  challengers,
  reviewed,
  onRetryReviewed,
  role,
  onRoleChange,
  proposalKey,
  decided,
  onDecided,
  onApprove,
  onReject,
}: TrustGatePanelProps) {
  const sliderId = useId();
  const requirementsId = useId();
  const reasonId = useId();
  const roleLabelId = useId();

  const [viewedKey, setViewedKey] = useState<string | null>(null);
  const [reasonDraft, setReasonDraft] = useState<{ key: string; value: string }>({ key: proposalKey, value: "" });
  const [dialogDraft, setDialogDraft] = useState<{ key: string; decision: Decision | null }>({ key: proposalKey, decision: null });
  const [errorDraft, setErrorDraft] = useState<{ key: string; message: string }>({ key: proposalKey, message: "" });
  const [busy, setBusy] = useState(false);

  const replayViewed = viewedKey === proposalKey;
  const reason = reasonDraft.key === proposalKey ? reasonDraft.value : "";
  const decision = dialogDraft.key === proposalKey ? dialogDraft.decision : null;
  const error = errorDraft.key === proposalKey ? errorDraft.message : "";

  const trimmedReason = reason.trim();
  const roleOk = role === "Model-risk reviewer";
  const reasonOk = trimmedReason.length >= 5;
  const alreadyCurrent = Math.abs(t - cur) < 0.0001;
  const canApprove = roleOk && replayViewed && reasonOk && !alreadyCurrent && !decided;
  const canReject = roleOk && replayViewed && !alreadyCurrent && !decided;

  const setReason = (value: string) => setReasonDraft({ key: proposalKey, value });
  const setError = (message: string) => setErrorDraft({ key: proposalKey, message });
  const openDialog = (next: Decision | null) => setDialogDraft({ key: proposalKey, decision: next });

  const requestApprove = () => {
    setError("");
    if (decided) {
      setError("A decision is already recorded for this proposal. Change the threshold or send a new proposal to decide again.");
      return;
    }
    if (alreadyCurrent) {
      setError("This proposal matches the current threshold, so there is nothing to approve. Move the slider or send a new proposal.");
      return;
    }
    if (!roleOk) {
      setError("Select the Model-risk reviewer role before approving.");
      return;
    }
    if (!replayViewed) {
      setError(`Confirm that you viewed the replay for proposal ${f2(t)} before approving.`);
      return;
    }
    if (!reasonOk) {
      setError("Enter a typed reason of at least 5 characters before approving.");
      return;
    }
    openDialog("approve");
  };

  const requestReject = () => {
    setError("");
    if (decided) {
      setError("A decision is already recorded for this proposal. Change the threshold or send a new proposal to decide again.");
      return;
    }
    if (alreadyCurrent) {
      setError("This proposal matches the current threshold, so there is nothing to reject. Move the slider or send a new proposal.");
      return;
    }
    if (!roleOk) {
      setError("Select the Model-risk reviewer role before rejecting.");
      return;
    }
    if (!replayViewed) {
      setError(`Confirm that you viewed the replay for proposal ${f2(t)} before rejecting.`);
      return;
    }
    openDialog("reject");
  };

  const confirmDecision = async () => {
    if (!decision || busy) return;
    if (decision === "approve" && !canApprove) {
      openDialog(null);
      setError("The approval requirements are no longer met. Check the role, replay confirmation and typed reason.");
      return;
    }
    if (decision === "reject" && !canReject) {
      openDialog(null);
      setError("The rejection requirements are no longer met. Check the role and replay confirmation.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (decision === "approve") await onApprove(trimmedReason);
      else await onReject(trimmedReason);
      openDialog(null);
      onDecided();
    } catch (err: unknown) {
      openDialog(null);
      setError(err instanceof Error && err.message ? err.message : "The decision could not be saved. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const reviewReady = reviewed.status === "ready" ? reviewed.data : null;

  const changeThreshold = (value: number) => {
    setViewedKey(null);
    setReasonDraft({ key: proposalKey, value: "" });
    setDialogDraft({ key: proposalKey, decision: null });
    setErrorDraft({ key: proposalKey, message: "" });
    onTChange(value);
  };

  const dialogTitle = decision === "approve" ? `Approve threshold ${f2(t)}?` : `Reject proposal ${f2(t)}?`;
  const confirmLabel = decision === "approve" ? `Approve threshold ${f2(t)}` : `Reject proposal ${f2(t)}`;

  return (
    <div className="card p-4">
      <H
        n={2}
        right={
          <span className="text-[13px] font-normal text-slate">
            current threshold <b className="text-navy tabular-nums">{f2(cur)}</b>
          </span>
        }
      >
        Trust Gate
      </H>

      <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_220px]">
        <label htmlFor={sliderId} className="flex flex-col gap-1 text-[13px] font-bold text-slate">
          Proposed threshold <span className="font-normal text-[12px]">0.50 to 0.95</span>
        </label>
        <div className="flex flex-col gap-1 text-[13px] font-bold text-slate">
          <span id={roleLabelId}>Acting as</span>
          <div
            role="group"
            aria-labelledby={roleLabelId}
            className="grid min-h-[44px] grid-cols-2 gap-1 rounded-xl border border-[#CFE0EC] bg-mist p-1"
          >
            {ROLES.map((item) => {
              const active = role === item;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    onRoleChange(item);
                    setError("");
                  }}
                  className={`min-h-[36px] cursor-pointer rounded-lg px-2 text-[13.5px] font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal ${
                    active ? "bg-navy text-white shadow-sm" : "bg-white text-navy hover:bg-ice"
                  }`}
                >
                  {item === "Investigator" ? "Analyst" : item}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex items-center gap-3 sm:col-span-2">
          <input
            id={sliderId}
            type="range"
            min={0.5}
            max={0.95}
            step={0.01}
            value={t}
            aria-valuetext={`${f2(t)} threshold`}
            onChange={(event) => changeThreshold(parseFloat(event.target.value))}
            className="min-h-[32px] flex-1 accent-[#086694]"
          />
          <span className="w-16 text-right text-[26px] font-bold leading-none tabular-nums">{f2(t)}</span>
        </div>
      </div>

      <section aria-labelledby="matured-replay-heading">
        <div className="mb-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <h3 id="matured-replay-heading" className="text-[14px] font-bold text-navy">Matured-label replay</h3>
          <span className="ml-auto text-[12px] font-bold text-slate tabular-nums">
            n = {int(rp.n)} scored rows · {int(rp.totalFraud)} fraud labels
          </span>
        </div>
        <p className="mb-2 text-[12px] leading-snug text-slate">
          Counts from alerts.json across the proposed threshold, before ({f2(rp.current)}) → after ({f2(rp.threshold)}). Same rows at both thresholds; no retraining.
        </p>
        {rp.n === 0 ? (
          <p className="rounded-xl border border-dashed border-[#CFE0EC] bg-mist/40 p-3 text-[13.5px] leading-snug text-slate">
            No scored rows with matured labels were exported for replay. Re-run the notebook export, then retry.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-2.5">
            <Delta label="Alerts" before={rp.before.alerts} after={rp.after.alerts} goodWhenDown />
            <Delta label="Fraud caught" before={rp.before.caught} after={rp.after.caught} />
            <Delta label="False alerts" before={rp.before.falseAlerts} after={rp.after.falseAlerts} goodWhenDown />
          </div>
        )}
      </section>

      <ReviewedReplayPanel reviewed={reviewed} onRetry={onRetryReviewed} />

      <ChallengerTablePanel table={challengers} />

      <div className="mt-3 space-y-2 rounded-xl bg-ice p-3 text-[13.5px] leading-snug">
        <p><b>Rationale:</b> {rationaleText(rp)}</p>
        <p>
          <b>Limits:</b> Replay is a same-data comparison on {int(rp.n)} exported rows with matured labels ({int(rp.totalFraud)} labelled fraud), not a live or holdout estimate, and it does not retrain the model. Reviewed-case counts use the latest resolved ledger outcome per alert
          {reviewReady ? ` (n = ${int(reviewReady.n)} matched${reviewReady.simulated > 0 ? `, ${int(reviewReady.simulated)} simulated` : ""})` : ""};
          simulated entries are labelled. Unlabelled recent windows are not judged here, and challenger rows do not replace the queue by themselves.
        </p>
      </div>

      <div className="mt-3 rounded-xl border border-[#CFE0EC] p-3">
        <label htmlFor={reasonId} className="flex flex-col gap-1 text-[13px] font-bold text-slate">
          Decision reason {roleOk ? "(required to approve)" : ""}
          <textarea
            id={reasonId}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setError("");
            }}
            rows={2}
            placeholder="Example: fewer false alerts with acceptable missed fraud"
            className="resize-y rounded-lg border border-[#CFE0EC] px-3 py-2 text-[14px] font-normal text-navy focus:border-teal focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal"
          />
        </label>

        <label className="mt-2.5 flex items-start gap-2 text-[13.5px] leading-snug text-navy">
          <input
            type="checkbox"
            checked={replayViewed}
            onChange={(event) => {
              setViewedKey(event.target.checked ? proposalKey : null);
              setError("");
            }}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[#086694]"
          />
          <span>I viewed the replay for proposal <b className="tabular-nums">{f2(t)}</b>.</span>
        </label>

        <ul id={requirementsId} className="mt-2 grid gap-1 text-[12.5px] leading-snug">
          <Requirement ok={roleOk}>Acting role is Model-risk reviewer.</Requirement>
          <Requirement ok={replayViewed}>Replay viewed for this proposal ({f2(t)}).</Requirement>
          <Requirement ok={reasonOk}>Typed reason has at least 5 characters.</Requirement>
        </ul>

        {decided && (
          <p role="status" className="mt-2 rounded-lg border border-teal/40 bg-teal/10 px-3 py-2 text-[13px] font-bold text-navy">
            Decision recorded for this proposal. Change the threshold or send a new proposal to decide again.
          </p>
        )}
        {!decided && alreadyCurrent && (
          <p className="mt-2 rounded-lg bg-mist px-3 py-2 text-[13px] leading-snug text-slate">
            Proposal {f2(t)} matches the current threshold. Move the slider or send a new proposal to review a change.
          </p>
        )}

        {error && (
          <p role="alert" className="mt-2 rounded-lg border border-[#C8472F]/40 bg-[#C8472F]/10 px-3 py-2 text-[13px] font-bold leading-snug text-[#8E2F1E]">
            {error}
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={requestApprove}
            aria-describedby={requirementsId}
            className="min-h-[42px] rounded-xl bg-navy px-6 py-2.5 text-[15px] font-bold text-white transition hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
          >
            Approve threshold
          </button>
          <button
            type="button"
            onClick={requestReject}
            aria-describedby={requirementsId}
            className="min-h-[42px] rounded-xl border-2 border-navy px-6 py-2 text-[15px] font-bold text-navy transition hover:bg-mist focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
          >
            Reject proposal
          </button>
          <span className="text-[12px] leading-snug text-slate">
            Both actions ask for confirmation, then write the audit log before the queue changes.
          </span>
        </div>
      </div>

      {decision && (
        <ConfirmDialog
          title={dialogTitle}
          confirmLabel={confirmLabel}
          busyLabel="Saving decision…"
          busy={busy}
          rejectStyle={decision === "reject"}
          onConfirm={() => { void confirmDecision(); }}
          onCancel={() => {
            if (!busy) openDialog(null);
          }}
        >
          {decision === "approve" ? (
            <>
              <p>
                <b>What changes:</b> new alerts will need a score of at least <b className="tabular-nums">{f2(t)}</b> (currently <b className="tabular-nums">{f2(cur)}</b>). The Alert queue will then use the new threshold.
              </p>
              <p>
                <b>What it costs:</b> on the matured-label replay (n = <span className="tabular-nums">{int(rp.n)}</span> rows), alerts go from <b className="tabular-nums">{int(rp.before.alerts)}</b> to <b className="tabular-nums">{int(rp.after.alerts)}</b>, labelled fraud caught from <b className="tabular-nums">{int(rp.before.caught)}</b> to <b className="tabular-nums">{int(rp.after.caught)}</b>, and false alerts from <b className="tabular-nums">{int(rp.before.falseAlerts)}</b> to <b className="tabular-nums">{int(rp.after.falseAlerts)}</b>.
                {reviewReady ? (
                  <> Among <span className="tabular-nums">{int(reviewReady.n)}</span> reviewed cases, flagged cases go from <span className="tabular-nums">{int(reviewReady.before.alerted)}</span> to <span className="tabular-nums">{int(reviewReady.after.alerted)}</span> and flagged Suspicious outcomes from <span className="tabular-nums">{int(reviewReady.before.suspicious)}</span> to <span className="tabular-nums">{int(reviewReady.after.suspicious)}</span>.</>
                ) : null}
              </p>
              <p className="rounded-lg bg-ice px-3 py-2">
                <b>Your reason:</b> “{trimmedReason}”
              </p>
              <p className="text-[13px] text-slate">
                Approving writes an audit entry as Model-risk reviewer before the queue updates. This changes the threshold for this demo session only; it does not retrain the model.
              </p>
            </>
          ) : (
            <>
              <p>
                <b>What changes:</b> nothing. The current threshold stays at <b className="tabular-nums">{f2(cur)}</b>, and the Alert queue keeps using it. Proposal <b className="tabular-nums">{f2(t)}</b> is closed.
              </p>
              <p>
                <b>What it costs:</b> no threshold change is made. The rejection is recorded, so this same proposal cannot be submitted again without changing the threshold or sending a new proposal.
              </p>
              {trimmedReason && (
                <p className="rounded-lg bg-ice px-3 py-2">
                  <b>Your reason:</b> “{trimmedReason}”
                </p>
              )}
              <p className="text-[13px] text-slate">
                Rejecting writes an audit entry as Model-risk reviewer before the screen updates.
              </p>
            </>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}
