import { useEffect, useState } from "react";
import * as api from "../api";
import { CaseHeader, CaseStoryCard, EventsCard, OutcomeCard, ReasonsCard, RelatedRecordsCard, SimilarCasesStrip } from "../components/CasePanels";
import { RoleBadge } from "../components/ui";
import { useCase, useGraphCase, useSimilarCases } from "../hooks/useCase";
import { stateSummary, useLedger } from "../hooks/useLedger";
import type { AlertState, Outcome } from "../types";

export default function CaseScreen({ id, tick, onSaved }: { id: string; tick: number; onSaved: (m: string) => void }) {
  const c = useCase(id, tick);
  const graphCase = useGraphCase(id);
  const similar = useSimilarCases(id, c?.alert ?? null, tick);
  const ledger = useLedger();
  const [out, setOut] = useState<Outcome | null>(null);
  const [note, setNote] = useState("");
  const [selNode, setSelNode] = useState<string | null>(null);
  const [hop, setHop] = useState(false);
  useEffect(() => { if (c?.review) { setOut(c.review.outcome); setNote(c.review.note); } else { setOut(null); setNote(""); } }, [id, c?.review?.outcome]);
  useEffect(() => { setSelNode(null); setHop(false); }, [id]);
  if (!c) return null;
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
          <ReasonsCard reasons={c.reasons} />
          <EventsCard events={c.events} selNode={selNode} onSelectNode={setSelNode} />
          <OutcomeCard
            outcomes={outcomes}
            out={out}
            note={note}
            onOutChange={setOut}
            onNoteChange={setNote}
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
