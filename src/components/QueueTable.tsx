import type { Alert } from "../types";
import { BandChip, C, money, Pill } from "./ui";

export function QueueTable({ list, bandF, onBandFChange, onOpen }: { list: Alert[]; bandF: string; onBandFChange: (b: string) => void; onOpen: (id: string) => void }) {
  return (
    <div className="card flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex items-center gap-2 border-b border-[#E3EDF4] px-5 py-3"><span className="mr-2 text-[17px] font-bold">Flagged transactions</span>{["All", "High", "Medium", "Low"].map((b) => <button key={b} onClick={() => onBandFChange(b)} className={`rounded-full border px-3.5 py-1 text-[13.5px] font-bold transition ${bandF === b ? "border-navy bg-navy text-white" : "border-[#CFE0EC] text-slate hover:bg-mist"}`}>{b}</button>)}<span className="ml-auto text-[13px] text-slate">{list.length} shown · click a row to open the case</span></div>
      <div className="min-h-0 flex-1 overflow-auto"><table className="w-full text-left text-[15px]"><thead className="sticky top-0 bg-mist text-[12.5px] uppercase tracking-wider text-slate"><tr>{["Alert", "Step", "Type", "Amount", "Risk", "Band", "Status"].map((h) => <th key={h} className="px-5 py-2.5">{h}</th>)}</tr></thead>
        <tbody>{list.slice(0, 9).map((a) => (<tr key={a.id} onClick={() => onOpen(a.id)} className="group cursor-pointer border-t border-[#E3EDF4] transition hover:bg-ice/70"><td className="px-5 py-[9px] font-bold text-teal group-hover:underline">{a.id}</td><td className="px-5">{a.step}</td><td className="px-5">{a.type}</td><td className="px-5">{money(a.amount)}</td>
          <td className="px-5"><div className="flex items-center gap-2"><div className="h-2 w-20 rounded-full bg-mist"><div className="h-2 rounded-full" style={{ width: `${a.riskScore * 100}%`, background: a.band === "High" ? C.amber : C.blue }} /></div><span className="w-9 text-[14px] font-bold">{a.riskScore.toFixed(2)}</span></div></td>
          <td className="px-5"><BandChip b={a.band} /></td><td className="px-5">{a.status === "Reviewed" ? <Pill tone="teal">Reviewed</Pill> : <Pill tone="outline">New</Pill>}</td></tr>))}</tbody></table></div>
    </div>
  );
}
