import { CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { AuditEntry, CurvePoint, Ledger, Replay } from "../types";
import { Delta } from "./Delta";
import { BandChip, C, H } from "./ui";

export function LedgerPanel({ lg }: { lg: Ledger }) {
  const pie = [{ name: "Suspicious", v: lg.counts.Suspicious, c: C.amber }, { name: "Likely legitimate", v: lg.counts["Likely legitimate"], c: C.teal }, { name: "Needs review", v: lg.counts["Needs review"], c: C.slate }];
  return (
    <>
      <div className="card p-4"><H n={1} right={<span className="text-[13px] font-normal text-slate">{lg.total} reviewed cases</span>}>Review ledger</H>
        <div className="flex items-center gap-4"><div className="relative h-[140px] w-[140px]"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={pie} dataKey="v" innerRadius={42} outerRadius={64} paddingAngle={3} stroke="none">{pie.map((p, i) => <Cell key={i} fill={p.c} />)}</Pie></PieChart></ResponsiveContainer><div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><b className="text-[26px] leading-none">{lg.total}</b><span className="text-[11px] text-slate">cases</span></div></div>
          <div className="space-y-2 text-[14px]">{pie.map((p) => <div key={p.name} className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm" style={{ background: p.c }} /><span className="w-[120px]">{p.name}</span><b>{p.v}</b></div>)}</div></div></div>
      <div className="card min-h-0 flex-1 p-4"><H>Alert precision by risk band</H><div className="mb-2 -mt-2 text-[12.5px] text-slate">Reviewed cases only. Indicative, small sample.</div>
        {lg.byBand.map((b) => { const p = b.n ? Math.round((b.suspicious / b.n) * 100) : 0; return (<div key={b.band} className="mb-3.5"><div className="mb-1 flex items-center justify-between"><BandChip b={b.band} /><span className="text-[15px] font-bold">{b.n ? `${p}%` : "n/a"} <span className="font-normal text-slate">(n = {b.n})</span></span></div><div className="h-3 rounded-full bg-mist"><div className="h-3 rounded-full bg-teal transition-all duration-700" style={{ width: `${p}%` }} /></div></div>); })}</div>
    </>
  );
}

export function TrustGatePanel({ cur, t, onTChange, rp, curve, onApprove, onReject }: { cur: number; t: number; onTChange: (t: number) => void; rp: Replay; curve: CurvePoint[]; onApprove: () => Promise<void>; onReject: () => Promise<void> }) {
  const dMissed = rp.before.caught - rp.after.caught, dFalse = rp.before.falseAlerts - rp.after.falseAlerts;
  return (
    <div className="card p-4"><H n={2} right={<span className="text-[13px] font-normal text-slate">current threshold <b className="text-navy">{cur.toFixed(2)}</b></span>}>Trust Gate</H>
      <div className="mb-2 flex items-center gap-4"><span className="text-[14px] font-bold">Proposed</span><input type="range" min={0.5} max={0.95} step={0.01} value={t} onChange={(e) => onTChange(parseFloat(e.target.value))} className="flex-1 accent-[#086694]" /><span className="w-14 text-right text-[24px] font-bold">{t.toFixed(2)}</span></div>
      <div className="h-[150px]"><ResponsiveContainer width="100%" height="100%"><LineChart data={curve} margin={{ top: 6, right: 10, left: -18, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#E3EDF4" /><XAxis dataKey="t" type="number" domain={[0.5, 0.95]} tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} /><Tooltip /><Legend wrapperStyle={{ fontSize: 12.5 }} /><ReferenceLine x={cur} stroke={C.navy} strokeDasharray="5 4" /><ReferenceLine x={t} stroke={C.amber} strokeWidth={3} />
        <Line dataKey="alerts" name="Alerts" stroke={C.blue} strokeWidth={2.5} dot={false} isAnimationActive={false} /><Line dataKey="caught" name="Fraud caught" stroke={C.teal} strokeWidth={2.5} dot={false} isAnimationActive={false} /><Line dataKey="falseAlerts" name="False alerts" stroke={C.amber} strokeWidth={2.5} dot={false} isAnimationActive={false} /></LineChart></ResponsiveContainer></div>
      <div className="mt-2 grid grid-cols-3 gap-3"><Delta label="Alerts" before={rp.before.alerts} after={rp.after.alerts} goodWhenDown /><Delta label="Fraud caught" before={rp.before.caught} after={rp.after.caught} /><Delta label="False alerts" before={rp.before.falseAlerts} after={rp.after.falseAlerts} goodWhenDown /></div>
      <div className="mt-3 rounded-xl bg-ice p-3 text-[14px] leading-snug"><b>Rationale:</b> removes {Math.max(dFalse, 0)} false alerts and {dMissed > 0 ? `misses ${dMissed} confirmed fraud case${dMissed > 1 ? "s" : ""}` : "keeps every confirmed fraud case"}. <b>Limits:</b> replayed on {rp.n} cases with matured labels; recent windows are excluded.</div>
      <div className="mt-3 flex items-center gap-3"><button onClick={async () => { await onApprove(); }} className="rounded-xl bg-navy px-7 py-2.5 text-[15px] font-bold text-white transition hover:brightness-125">Approve</button><button onClick={async () => { await onReject(); }} className="rounded-xl border-2 border-navy px-7 py-2 text-[15px] font-bold text-navy hover:bg-mist">Reject</button><span className="ml-auto text-[12.5px] text-slate">Challenger models: <b>extension, not implemented</b></span></div></div>
  );
}

export function AuditLogPanel({ log }: { log: AuditEntry[] }) {
  return (
    <div className="card min-h-0 flex-1 overflow-hidden p-4"><H>Audit log</H>{log.length === 0 ? <div className="text-[14px] text-slate">No decisions yet. Approvals and rejections are recorded here.</div> : log.slice(0, 3).map((e, i) => <div key={i} className="fade-up mb-2 flex gap-3 rounded-xl bg-mist px-3 py-2 text-[14px]"><b className="text-teal">{e.at}</b><span><b>{e.role}:</b> {e.text}</span></div>)}</div>
  );
}
