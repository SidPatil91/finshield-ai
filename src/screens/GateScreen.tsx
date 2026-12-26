import { useState } from "react";
import * as api from "../api";
import { TrustGatePanel } from "../components/GatePanels";
import {
  LedgerOverviewPanel,
  LedgerTablePanel,
  PersistentAuditLogPanel,
  ReviewerOutcomeForm,
} from "../components/FeedbackPanels";
import { ErrorState, LoadingState, RoleBadge } from "../components/ui";
import { useData } from "../hooks/useData";
import { useGate, useReviewedReplay } from "../hooks/useGate";
import { stateSummary, useLedger, type NewLedgerInput } from "../hooks/useLedger";
import type { Alert, LedgerRecord, Role } from "../types";

const nowLabel = () =>
  new Date().toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

export default function GateScreen({
  tick,
  onChange,
  proposedThreshold,
}: {
  tick: number;
  onChange: (m: string) => void;
  proposedThreshold?: { value: number; nonce: number } | null;
}) {
  const ledger = useLedger();
  const gate = useGate(tick, proposedThreshold);
  const [role, setRole] = useState<Role>("Investigator");
  const [decidedKeys, setDecidedKeys] = useState<ReadonlySet<string>>(() => new Set<string>());
  const cur = gate.state.status === "ready" ? gate.state.data.cur : null;
  const reviewed = useReviewedReplay(gate.t, cur, tick, ledger.entries);
  const alerts = useData<Alert[]>(() => api.getAlerts(), [tick]);
  const [correctionTarget, setCorrectionTarget] = useState<LedgerRecord | null>(null);

  if (gate.state.status === "loading") {
    return (
      <div className="flex h-full min-h-0 flex-col gap-4" aria-busy="true">
        <span className="sr-only" role="status">Loading the Trust Gate replay, reviewed cases and audit log</span>
        <LoadingState label="Loading threshold replay, reviewed cases and challenger metrics from alerts.json, the ledger and metrics.json…" />
      </div>
    );
  }

  if (gate.state.status === "error") {
    return (
      <div className="flex h-full items-center justify-center">
        <ErrorState
          title="Trust Gate could not load its replay"
          message={gate.state.message}
          onRetry={gate.reload}
        />
      </div>
    );
  }

  const { cur: current, rp, challengers } = gate.state.data;
  const t = gate.t;

  const loadSimulated = async () => {
    const count = await ledger.resetToSimulated();
    setCorrectionTarget(null);
    onChange(`${count} simulated reviewer entries loaded. Labelled simulated.`);
  };

  const onSaveOutcome = (input: NewLedgerInput) => {
    ledger.appendEntry(input);
    ledger.appendAudit({
      at: nowLabel(),
      role: input.role,
      text: `Alert ${input.alertId} ${stateSummary(input.state)}${input.supersedes ? ` (supersedes ${input.supersedes})` : ""}${input.note ? ` — ${input.note}` : ""}`,
      ...(input.supersedes ? { supersedes: input.supersedes } : {}),
    });
    onChange(`${input.alertId} ledger entry saved.`);
  };

  const approve = async (reason: string) => {
    const reviewedCount = reviewed.state.status === "ready" ? `; reviewed cases n=${reviewed.state.data.n}` : "";
    ledger.appendAudit({
      at: nowLabel(),
      role: "Model-risk reviewer",
      text: `Trust Gate: threshold changed from ${current.toFixed(2)} to ${t.toFixed(2)} after replay review (matured-label n=${rp.n}, fraud labels=${rp.totalFraud}${reviewedCount}). Reason: ${reason}`,
    });
    await api.approveThreshold(t);
    onChange(`Threshold set to ${t.toFixed(2)}. Logged in the audit log.`);
  };

  const reject = async (reason: string) => {
    ledger.appendAudit({
      at: nowLabel(),
      role: "Model-risk reviewer",
      text: `Trust Gate: proposed threshold ${t.toFixed(2)} rejected; ${current.toFixed(2)} kept. Reason: ${reason || "No reason entered"}`,
    });
    await api.rejectThreshold(t);
    onChange("Proposal rejected. Threshold unchanged.");
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <RoleBadge stage="Feedback" role="human" />
        <span className="text-[12.5px] text-slate">
          Outcomes are appended to a local ledger; Trust Gate decisions need a Model-risk reviewer, a viewed replay, a typed reason and audit entry.
        </span>
        {proposedThreshold && (
          <span role="status" className="rounded-full bg-amber/20 px-3 py-0.5 text-[12.5px] font-bold text-navy tabular-nums">
            Proposal from Threshold Studio: {proposedThreshold.value.toFixed(2)} (awaiting human review)
          </span>
        )}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto pr-1 xl:grid-cols-[1.05fr_1fr] xl:overflow-hidden">
        <div className="flex min-h-0 flex-col gap-4 xl:overflow-y-auto xl:pr-1">
          <ReviewerOutcomeForm
            alerts={alerts ?? []}
            latestByAlert={ledger.latestByAlert}
            correctionTarget={correctionTarget}
            onClearCorrection={() => setCorrectionTarget(null)}
            onSubmit={onSaveOutcome}
          />
          {ledger.storageNote && (
            <p role="status" className="rounded-xl border border-amber bg-amber/15 px-3 py-2 text-[13px] font-bold text-navy">
              {ledger.storageNote}
            </p>
          )}
          <LedgerOverviewPanel
            summary={ledger.summary}
            entries={ledger.entries}
            onLoadSimulated={loadSimulated}
            onExportNote={() => undefined}
          />
          <LedgerTablePanel
            entries={ledger.entries}
            onCorrect={(record) => {
              setCorrectionTarget(record);
              window.scrollTo({ top: 0, behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
            }}
          />
        </div>
        <div className="flex min-h-0 flex-col gap-4 xl:overflow-y-auto xl:pr-1">
          <TrustGatePanel
            cur={current}
            t={t}
            onTChange={gate.setT}
            rp={rp}
            challengers={challengers}
            reviewed={reviewed.state}
            onRetryReviewed={reviewed.reload}
            role={role}
            onRoleChange={setRole}
            proposalKey={gate.proposalKey}
            decided={decidedKeys.has(gate.proposalKey)}
            onDecided={() => setDecidedKeys((prev) => new Set(prev).add(gate.proposalKey))}
            onApprove={approve}
            onReject={reject}
          />
          <PersistentAuditLogPanel log={ledger.auditLog} />
        </div>
      </div>
    </div>
  );
}
