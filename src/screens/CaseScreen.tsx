import { useEffect, useState } from "react";
import * as api from "../api";
import { CaseHeader, CaseStoryCard, EventsCard, OutcomeCard, ReasonsCard, RelatedRecordsCard, SimilarCasesStrip, ThresholdGapHint, buildReviewerNote } from "../components/CasePanels";
import { ErrorState, EmptyState, LoadingState, RoleBadge } from "../components/ui";
import { useGraphCase, useSimilarCases } from "../hooks/useCase";
import { stateSummary, useLedger } from "../hooks/useLedger";
import type { AlertState, CaseDetail, Outcome } from "../types";

export default function CaseScreen({ id, tick, onSaved }: { id: string; tick: number; onSaved: (m: string) => void }) {
  const graphCase = useGraphCase(id);
  const ledger = useLedger();
  const [out, setOut] = useState<Outcome | null>(null);
  const [note, setNote] = useState("");
  const [selNode, setSelNode] = useState<string | null>(null);
  const [hop, setHop] = useState(false);
  const [c, setC] = useState<CaseDetail | null>(null);
  const similar = useSimilarCases(id, c?.alert ?? null, tick);
  const [status, setStatus] = useState<"loading" | "error" | "ready">("loading");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [threshold, setThreshold] = useState<number | null>(null);
  useEffect(() => {
    let on = true;
    api.getThreshold().then(
      (t) => { if (on) setThreshold(t); },
      () => { if (on) setThreshold(null); },
    );
    return () => { on = false; };
  }, [tick, attempt]);
  useEffect(() => {
    let on = true;
    setStatus("loading");
    setError("");
    api.getCase(id).then(
      (d) => { if (on) { setC(d); setStatus("ready"); } },
      (e: unknown) => {
        if (on) {
          setC(null);
          setError(e instanceof Error ? e.message : "The alert could not be read from alerts.json.");
          setStatus("error");
        }
      },
    );
    return () => { on = false; };
  }, [id, tick, attempt]);
  useEffect(() => { if (c?.review) { setOut(c.review.outcome); setNote(c.review.note); } else { setOut(null); setNote(""); } }, [id, c?.review?.outcome]);
  useEffect(() => { setSelNode(null); setHop(false); }, [id]);
  if (status === "loading") {
    return (
      <div className="flex h-full min-h-0 flex-col gap-3" aria-busy="true">
        <div><RoleBadge stage="Connect" role="graph logic" /></div>
        <LoadingState label="Loading case evidence, graph links and similar cases…" />
      </div>
    );
  }
  if (status === "error") {
    return (
      <div className="flex h-full items-center justify-center">
        <ErrorState title="Case could not be loaded" message={error} onRetry={() => setAttempt((n) => n + 1)} />
      </div>
    );
  }
  if (!c) {
    return (
      <div className="flex h-full items-center justify-center">
        <EmptyState
          title="Alert not found"
          message={`alerts.json has no row for ${id}. Pick another alert from the Detect queue.`}
          actionLabel="Retry loading"
          onAction={() => setAttempt((n) => n + 1)}
        />
      </div>
    );
  }
  const outcomes: Outcome[] = ["Suspicious", "Likely legitimate", "Needs review"];
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div><RoleBadge stage="Connect" role="graph logic" /></div>
      <div className="grid min-h-0 flex-1 grid-cols-[1.15fr_1fr] grid-rows-[auto_1fr] gap-4">
        <CaseHeader a={c.alert} />
        <div className="flex min-h-0 flex-col gap-4">
          <RelatedRecordsCard c={c} graphCase={graphCase} selNode={selNode} setSelNode={setSelNode} hop={hop} setHop={setHop} />
          <CaseStoryCard c={c} graphCase={graphCase} />
          <SimilarCasesStrip similar={similar} />
        </div>
        <div className="flex min-h-0 flex-col gap-4">
          {threshold !== null && <ThresholdGapHint score={c.alert.riskScore} amount={c.alert.amount} threshold={threshold} />}
          <ReasonsCard reasons={c.reasons} />
          <EventsCard events={c.events} selNode={selNode} onSelectNode={setSelNode} />
          <OutcomeCard
            outcomes={outcomes}
            out={out}
            note={note}
            onOutChange={setOut}
            onNoteChange={setNote}
            onDraftNote={() => setNote(buildReviewerNote(c, graphCase))}
            saveDisabled={!out}
            onSave={async () => {
              await api.saveOutcome(id, out!, note);
              const at = new Date().toISOString();
              const state: AlertState = { status: "resolved", outcome: out!, note: note.trim(), at, by: "Investigator" };
              const supersedes = ledger.latestByAlert.get(id)?.id;
              ledger.appendEntry({
                alertId: id, band: c.alert.band, role: "Investigator", state, note,
                ...(supersedes ? { supersedes } : {}),
              });
              ledger.appendAudit({
                at: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
                role: "Investigator",
                text: `Alert ${id} ${stateSummary(state)}${supersedes ? ` (supersedes ${supersedes})` : ""}${note.trim() ? ` — ${note.trim()}` : ""}`,
                ...(supersedes ? { supersedes } : {}),
              });
              onSaved(`${id} saved as "${out}". Ledger updated.`);
            }}
          />
        </div>
      </div>
    </div>
  );
}
