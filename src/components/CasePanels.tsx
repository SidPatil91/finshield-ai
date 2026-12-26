import type { Alert, CaseDetail, EventRow, GraphCase, Outcome } from "../types";
import type { SimilarCase } from "../hooks/useCase";
import { Graph } from "./Graph";
import { BandChip, H, money, Pill } from "./ui";

export function CaseHeader({ a }: { a: Alert }) {
  return (
    <div className="card col-span-2 flex items-center gap-9 px-6 py-3.5">
      <div><div className="text-[12px] font-bold uppercase tracking-wider text-slate">Flagged transaction</div><div className="text-[25px] font-bold leading-tight text-teal">{a.id}</div></div>
      {[["Type", a.type], ["Amount", money(a.amount)], ["Step (hour)", String(a.step)], ["Risk score", a.riskScore.toFixed(2)]].map(([k, v]) => <div key={k}><div className="text-[12px] font-bold uppercase tracking-wider text-slate">{k}</div><div className="text-[20px] font-bold tabular-nums">{v}</div></div>)}
      <div className="ml-auto flex items-center gap-2"><BandChip b={a.band} />{a.status === "Reviewed" && <Pill tone="teal">Reviewed</Pill>}<Pill tone="outline">Links are evidence, not proof</Pill></div>
    </div>
  );
}

export function RelatedRecordsCard({
  c, graphCase, selNode, setSelNode, hop, setHop,
}: {
  c: CaseDetail; graphCase?: GraphCase | null;
  selNode: string | null; setSelNode: (s: string | null) => void; hop: boolean; setHop: (v: boolean) => void;
}) {
  return (
    <div className="card flex min-h-[400px] flex-1 flex-col p-4">
      <H n={1} right={<button onClick={() => setHop(!hop)} aria-expanded={hop} className={`rounded-full border px-3.5 py-1 text-[13px] font-bold transition ${hop ? "border-navy bg-navy text-white" : "border-teal text-teal hover:bg-mist"} focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal`}>{hop ? "Hide second hop" : "Expand second hop"}</button>}>Related records</H>
      <div className="flex min-h-[300px] flex-1 flex-col"><Graph c={c} graphCase={graphCase} selNode={selNode} setSelNode={setSelNode} hop={hop} /></div>
    </div>
  );
}

function buildStory(c: CaseDetail, graphCase: GraphCase | null): string[] {
  const a = c.alert;
  const flagged = c.events.find((e) => e.flagged);
  const from = flagged?.from ?? c.events[0]?.from ?? "the origin account";
  const to = flagged?.to ?? c.events[0]?.to ?? "the destination account";
  const edges = [...(graphCase?.edges ?? [])].sort((x, y) => x.step - y.step);
  const earlier = edges.filter((e) => e.step < a.step);
  const later = edges.filter((e) => e.step > a.step);
  const sentences: string[] = [];
  if (earlier.length > 0) {
    const e = earlier[0];
    sentences.push(`At step ${e.step}, graph.json records a ${e.type} of ${money(e.amount)} from ${e.source} to ${e.target}${earlier.length > 1 ? ` (${earlier.length} records before this alert)` : ""}.`);
  }
  sentences.push(`At step ${a.step}, the model scored this ${a.type} of ${money(a.amount)} from ${from} to ${to} at ${a.riskScore.toFixed(2)} (${a.band} band) and raised alert ${a.id}.`);
  if (later.length > 0) {
    const e = later[0];
    sentences.push(`Afterward, at step ${e.step}, graph.json links ${e.source} to ${e.target} through a ${e.type} of ${money(e.amount)}${later.length > 1 ? `, the first of ${later.length} later records` : ""}.`);
  }
  if (graphCase) {
    const counts = new Map<string, number>();
    graphCase.nodes.forEach((n) => counts.set(n.kind, (counts.get(n.kind) ?? 0) + 1));
    const parts = Array.from(counts.entries()).map(([k, v]) => `${v} ${k}${v === 1 ? "" : "s"}`);
    const syntheticCount = graphCase.nodes.filter((n) => n.synthetic).length;
    const neighbourhood = parts.length > 0 ? parts.join(", ") : "no neighbouring nodes";
    sentences.push(`The graph adds ${graphCase.nodes.length} node${graphCase.nodes.length === 1 ? "" : "s"} (${neighbourhood})${syntheticCount > 0 ? `, including ${syntheticCount} synthetic device${syntheticCount === 1 ? "" : "s"} labelled "synthetic"` : ""}.`);
  } else {
    sentences.push("graph.json returned no neighbourhood for this alert, so no links are drawn.");
  }
  sentences.push("These links are evidence for the investigator, not proof of fraud.");
  return sentences.slice(0, 5);
}

export function buildReviewerNote(c: CaseDetail, graphCase: GraphCase | null): string {
  const a = c.alert;
  const top = [...c.reasons]
    .sort((x, y) => y.weight - x.weight || x.text.localeCompare(y.text))
    .slice(0, 2);
  const reasonPart = top.length > 0
    ? top.map((r) => `${r.text} (${r.weight}% weight)`).join("; ")
    : "no reason codes were exported";
  const opening = `Alert ${a.id} (${a.type} ${money(a.amount)}, risk ${a.riskScore.toFixed(2)}, ${a.band} band) is flagged with top model reasons: ${reasonPart}.`;
  const edges = graphCase
    ? [...graphCase.edges].sort((x, y) => x.step - y.step || x.source.localeCompare(y.source) || x.target.localeCompare(y.target))
    : [];
  if (!graphCase || graphCase.nodes.length === 0) {
    return `${opening} graph.json returned no linked records for this alert, so this draft relies on the model reasons alone; links are evidence for review, not proof of fraud.`;
  }
  const synthetic = graphCase.nodes.filter((n) => n.synthetic).length;
  const first = edges[0];
  const linkPart = first
    ? `starting with a step ${first.step} ${first.type} of ${money(first.amount)} from ${first.source} to ${first.target}`
    : "with no edges exported";
  return `${opening} graph.json adds ${graphCase.nodes.length} node${graphCase.nodes.length === 1 ? "" : "s"} and ${edges.length} edge${edges.length === 1 ? "" : "s"}, ${linkPart}${synthetic > 0 ? `, including ${synthetic} synthetic device${synthetic === 1 ? "" : "s"}` : ""}; these links are leads, not proof of fraud.`;
}

export function ThresholdGapHint({ score, amount, threshold }: { score: number; amount: number; threshold: number }) {
  const gap = score - threshold;
  const relation = Math.abs(gap) < 0.005
    ? "at"
    : gap > 0
      ? `${gap.toFixed(2)} above`
      : `${Math.abs(gap).toFixed(2)} below`;
  return (
    <p className="rounded-lg bg-ice px-3 py-2 text-[12.5px] leading-snug text-navy" aria-label="Threshold gap">
      <b>Threshold gap:</b> alert score <b className="tabular-nums">{score.toFixed(2)}</b> is {relation} the active threshold{" "}
      <b className="tabular-nums">{threshold.toFixed(2)}</b>; transaction amount <b className="tabular-nums">{money(amount)}</b>.
      {" "}The threshold gates risk score only, not amount.
    </p>
  );
}

export function CaseStoryCard({ c, graphCase }: { c: CaseDetail; graphCase: GraphCase | null }) {
  const sentences = buildStory(c, graphCase);
  return (
    <div className="card p-4">
      <H n={2} right={<span className="text-[12px] font-normal text-slate">template-built · no LLM</span>}>Case story</H>
      <p className="text-[14.5px] leading-relaxed text-navy">{sentences.join(" ")}</p>
      <p className="mt-2 text-[12px] text-slate">Written in time order from the alert and graph.json. Links are evidence, not proof.</p>
    </div>
  );
}

export function SimilarCasesStrip({ similar }: { similar: SimilarCase[] | null }) {
  return (
    <section className="card p-4" aria-label="Similar past cases">
      <H n={3} right={<span className="text-[12px] font-normal text-slate">same type · nearest amount and hour</span>}>Similar past cases</H>
      {similar === null ? (
        <p className="text-[13.5px] text-slate">Finding earlier alerts with a similar amount and hour...</p>
      ) : similar.length === 0 ? (
        <p className="text-[13.5px] text-slate">No earlier alerts of this type are available to compare in the queue data.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2">
          {similar.map((s) => (
            <li key={s.id} className="rounded-xl border border-[#E3EDF4] bg-mist/60 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-teal">{s.id}</span>
                <Pill tone={s.review ? (s.review.outcome === "Suspicious" ? "amber" : s.review.outcome === "Likely legitimate" ? "teal" : "outline") : "soft"}>{s.review ? s.review.outcome : "Not reviewed"}</Pill>
              </div>
              <div className="mt-0.5 text-[13px] text-slate tabular-nums">step {s.step} · {s.type} · {money(s.amount)} · risk {s.riskScore.toFixed(2)}</div>
              {s.review?.note && <div className="mt-0.5 truncate text-[12px] text-slate" title={s.review.note}>Note: {s.review.note}</div>}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[12px] text-slate">Ranked by relative amount difference and hour (step) gap among earlier alerts of the same type. Outcomes are simulated reviewer entries from this session.</p>
    </section>
  );
}

export function ReasonsCard({ reasons }: { reasons: CaseDetail["reasons"] }) {
  return (
    <div className="card p-4"><H n={4} right={<span className="text-[12px] font-normal text-slate">relative influence, illustrative</span>}>Why flagged</H>
      {reasons.map((r) => (<div key={r.text} className="mb-2.5"><div className="mb-1 flex justify-between gap-3 text-[14.5px]"><span>{r.text}</span><b className="tabular-nums">{r.weight}%</b></div><div className="h-2 rounded-full bg-mist"><div className="h-2 rounded-full bg-amber transition-all duration-700" style={{ width: `${r.weight * 1.6}%` }} /></div></div>))}</div>
  );
}

export function EventsCard({ events, selNode, onSelectNode }: { events: EventRow[]; selNode: string | null; onSelectNode: (id: string | null) => void }) {
  return (
    <div className="card flex min-h-0 flex-1 flex-col overflow-hidden p-4"><H n={5} right={<span className="text-[12px] font-normal text-slate">oldest first</span>}>Events in timestamp order</H>
      <div className="relative min-h-0 flex-1 space-y-1.5 overflow-y-auto pl-5"><span className="absolute bottom-2 left-[7px] top-2 w-[2px] bg-[#CFE0EC]" />{events.map((e, i) => (<div key={i} onMouseEnter={() => onSelectNode(e.flagged ? null : e.to)} className={`relative flex items-center gap-3 rounded-lg px-3 py-1.5 text-[14px] ${e.flagged ? "bg-amber/25 font-bold" : selNode === e.to ? "bg-ice" : ""}`}><span className={`absolute -left-[18px] h-3 w-3 rounded-full border-2 border-white ${e.flagged ? "bg-amber" : "bg-teal"}`} /><span className="w-10 font-bold text-slate tabular-nums">{e.step}</span><span className="w-[84px]">{e.type}</span><span className="w-[72px] tabular-nums">{money(e.amount)}</span><span className="text-slate">{e.from} to {e.to}</span></div>))}</div></div>
  );
}

export function OutcomeCard({ outcomes, out, note, onOutChange, onNoteChange, onDraftNote, onSave, saveDisabled }: { outcomes: Outcome[]; out: Outcome | null; note: string; onOutChange: (o: Outcome) => void; onNoteChange: (n: string) => void; onDraftNote: () => void; onSave: () => Promise<void>; saveDisabled: boolean }) {
  return (
    <div className="card p-4"><H n={6}>Record outcome</H>
      <div className="mb-3 flex gap-2">{outcomes.map((o) => <button key={o} type="button" onClick={() => onOutChange(o)} aria-pressed={out === o} className={`rounded-full border px-4 py-1.5 text-[14px] font-bold transition ${out === o ? "border-navy bg-navy text-white" : "border-teal text-teal hover:bg-mist"} focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal`}>{o}</button>)}</div>
      <div className="flex flex-wrap gap-3"><input value={note} onChange={(e) => onNoteChange(e.target.value)} placeholder="Reviewer note" aria-label="Reviewer note" className="min-w-[200px] flex-1 rounded-xl border border-[#CFE0EC] px-3 py-2 text-[15px] outline-none focus:border-teal focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal" /><button type="button" onClick={onDraftNote} className="min-h-[40px] cursor-pointer rounded-xl border-2 border-teal px-4 py-2 text-[14px] font-bold text-teal transition hover:bg-mist focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy">Draft reviewer note from evidence</button><button type="button" disabled={saveDisabled} onClick={onSave} className="rounded-xl bg-teal px-5 py-2 text-[15px] font-bold text-white transition hover:brightness-110 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy">Save to ledger</button></div>
      <p className="mt-2 text-[12px] text-slate">Draft is template-composed from the top model reasons and graph.json links. Edit it before saving.</p></div>
  );
}
