import { useState } from "react";
import * as api from "../api";
import { TrustGatePanel } from "../components/GatePanels";
import {
  LedgerOverviewPanel,
  LedgerTablePanel,
  PersistentAuditLogPanel,
  ReviewerOutcomeForm,
} from "../components/FeedbackPanels";
import { RoleBadge } from "../components/ui";
import { useData } from "../hooks/useData";
import { useGate } from "../hooks/useGate";
import { stateSummary, useLedger, type NewLedgerInput } from "../hooks/useLedger";
import type { Alert, LedgerRecord } from "../types";

export default function GateScreen({ tick, onChange }: { tick: number; onChange: (m: string) => void }) {
  const { cur, curve, t, setT, rp } = useGate(tick);
  const ledger = useLedger();
  const alerts = useData<Alert[]>(() => api.getAlerts(), [tick]);
  const [correctionTarget, setCorrectionTarget] = useState<LedgerRecord | null>(null);
  if (!rp || cur === null || !curve) return null;

  const nowLabel = () =>
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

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

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex items-center gap-3">
        <RoleBadge stage="Feedback" role="human" />
        <span className="text-[12.5px] text-slate">
          Outcomes are appended to a local ledger; Trust Gate changes require a human approval and audit entry.
        </span>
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
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        </div>
        <div className="flex min-h-0 flex-col gap-4 xl:overflow-y-auto xl:pr-1">
          <TrustGatePanel
            cur={cur}
            t={t}
            onTChange={setT}
            rp={rp}
            curve={curve}
            onApprove={async () => {
              await api.approveThreshold(t);
              ledger.appendAudit({
                at: nowLabel(),
                role: "Model-risk reviewer",
                text: `Threshold changed from ${cur.toFixed(2)} to ${t.toFixed(2)} after replay review`,
              });
              onChange(`Threshold set to ${t.toFixed(2)}. Logged in the audit trail.`);
            }}
            onReject={async () => {
              await api.rejectThreshold(t);
              ledger.appendAudit({
                at: nowLabel(),
                role: "Model-risk reviewer",
                text: `Proposed threshold ${t.toFixed(2)} rejected, ${cur.toFixed(2)} kept`,
              });
              onChange("Proposal rejected. Threshold unchanged.");
            }}
          />
          <PersistentAuditLogPanel log={ledger.auditLog} />
        </div>
      </div>
    </div>
  );
}
