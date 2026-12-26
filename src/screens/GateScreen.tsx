import * as api from "../api";
import { AuditLogPanel, LedgerPanel, TrustGatePanel } from "../components/GatePanels";
import { RoleBadge } from "../components/ui";
import { useGate } from "../hooks/useGate";

export default function GateScreen({ tick, onChange }: { tick: number; onChange: (m: string) => void }) {
  const { lg, cur, curve, t, setT, rp, log } = useGate(tick);
  if (!lg || !rp || !log || cur === null || !curve) return null;
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div><RoleBadge stage="Feedback" role="human" /></div>
      <div className="grid min-h-0 flex-1 grid-cols-[1fr_1.45fr] gap-4">
        <div className="flex min-h-0 flex-col gap-4">
          <LedgerPanel lg={lg} />
        </div>
        <div className="flex min-h-0 flex-col gap-4">
          <TrustGatePanel
            cur={cur}
            t={t}
            onTChange={setT}
            rp={rp}
            curve={curve}
            onApprove={async () => { await api.approveThreshold(t); onChange(`Threshold set to ${t.toFixed(2)}. Logged in the audit trail.`); }}
            onReject={async () => { await api.rejectThreshold(t); onChange("Proposal rejected. Threshold unchanged."); }}
          />
          <AuditLogPanel log={log} />
        </div>
      </div>
    </div>
  );
}
