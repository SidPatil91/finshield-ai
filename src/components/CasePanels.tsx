import type { Alert, CaseDetail, EventRow, Outcome } from "../types";
import { Graph } from "./Graph";
import { BandChip, H, money, Pill } from "./ui";

export function CaseHeader({ a }: { a: Alert }) {
  return (
    <div className="card col-span-2 flex items-center gap-9 px-6 py-3.5">
      <div><div className="text-[12px] font-bold uppercase tracking-wider text-slate">Flagged transaction</div><div className="text-[25px] font-bold leading-tight text-teal">{a.id}</div></div>
      {[["Type", a.type], ["Amount", money(a.amount)], ["Step (hour)", String(a.step)], ["Risk score", a.riskScore.toFixed(2)]].map(([k, v]) => <div key={k}><div className="text-[12px] font-bold uppercase tracking-wider text-slate">{k}</div><div className="text-[20px] font-bold">{v}</div></div>)}
      <div className="ml-auto flex items-center gap-2"><BandChip b={a.band} />{a.status === "Reviewed" && <Pill tone="teal">Reviewed</Pill>}<Pill tone="outline">Links are evidence, not proof</Pill></div>
    </div>
  );
}

export function RelatedRecordsCard({ c, selNode, setSelNode, hop, setHop }: { c: CaseDetail; selNode: string | null; setSelNode: (s: string | null) => void; hop: boolean; setHop: (v: boolean) => void }) {
  return (
    <div className="card flex min-h-0 flex-col p-4"><H n={2} right={<button onClick={() => setHop(!hop)} className={`rounded-full border px-3.5 py-1 text-[13px] font-bold transition ${hop ? "border-navy bg-navy text-white" : "border-teal text-teal hover:bg-mist"}`}>{hop ? "Hide second hop" : "Expand second hop"}</button>}>Related records</H><div className="min-h-0 flex-1"><Graph c={c} selNode={selNode} setSelNode={setSelNode} hop={hop} /></div></div>
  );
}

export function ReasonsCard({ reasons }: { reasons: CaseDetail["reasons"] }) {
  return (
    <div className="card p-4"><H n={1} right={<span className="text-[12px] font-normal text-slate">relative influence, illustrative</span>}>Why flagged</H>
      {reasons.map((r) => (<div key={r.text} className="mb-2.5"><div className="mb-1 flex justify-between gap-3 text-[14.5px]"><span>{r.text}</span><b>{r.weight}%</b></div><div className="h-2 rounded-full bg-mist"><div className="h-2 rounded-full bg-amber transition-all duration-700" style={{ width: `${r.weight * 1.6}%` }} /></div></div>))}</div>
  );
}

export function EventsCard({ events, selNode, onSelectNode }: { events: EventRow[]; selNode: string | null; onSelectNode: (id: string | null) => void }) {
  return (
    <div className="card min-h-0 flex-1 overflow-hidden p-4"><H>Events in timestamp order</H>
      <div className="relative space-y-1.5 pl-5"><span className="absolute bottom-2 left-[7px] top-2 w-[2px] bg-[#CFE0EC]" />{events.map((e, i) => (<div key={i} onMouseEnter={() => onSelectNode(e.flagged ? null : e.to)} className={`relative flex items-center gap-3 rounded-lg px-3 py-1.5 text-[14px] ${e.flagged ? "bg-amber/25 font-bold" : selNode === e.to ? "bg-ice" : ""}`}><span className={`absolute -left-[18px] h-3 w-3 rounded-full border-2 border-white ${e.flagged ? "bg-amber" : "bg-teal"}`} /><span className="w-10 font-bold text-slate">{e.step}</span><span className="w-[84px]">{e.type}</span><span className="w-[72px]">{money(e.amount)}</span><span className="text-slate">{e.from} to {e.to}</span></div>))}</div></div>
  );
}

export function OutcomeCard({ outcomes, out, note, onOutChange, onNoteChange, onSave, saveDisabled }: { outcomes: Outcome[]; out: Outcome | null; note: string; onOutChange: (o: Outcome) => void; onNoteChange: (n: string) => void; onSave: () => Promise<void>; saveDisabled: boolean }) {
  return (
    <div className="card p-4"><H n={4}>Record outcome</H>
      <div className="mb-3 flex gap-2">{outcomes.map((o) => <button key={o} onClick={() => onOutChange(o)} className={`rounded-full border px-4 py-1.5 text-[14px] font-bold transition ${out === o ? "border-navy bg-navy text-white" : "border-teal text-teal hover:bg-mist"}`}>{o}</button>)}</div>
      <div className="flex gap-3"><input value={note} onChange={(e) => onNoteChange(e.target.value)} placeholder="Reviewer note" className="flex-1 rounded-xl border border-[#CFE0EC] px-3 py-2 text-[15px] outline-none focus:border-teal" /><button disabled={saveDisabled} onClick={onSave} className="rounded-xl bg-teal px-5 py-2 text-[15px] font-bold text-white transition hover:brightness-110 disabled:opacity-40">Save to ledger</button></div></div>
  );
}
