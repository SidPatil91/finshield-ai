import { useEffect, useRef, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import * as api from "./api";
import type { Alert, AuditEntry, CaseDetail, CurvePoint, DriftResult, Ledger, Outcome, Replay } from "./types";

type Screen = "queue" | "case" | "drift" | "gate";
const STAGES: { id: Screen; stage: string; label: string }[] = [
  { id: "queue", stage: "Detect", label: "Alert queue" }, { id: "case", stage: "Connect", label: "Case investigation" },
  { id: "drift", stage: "Monitor", label: "Drift monitor" }, { id: "gate", stage: "Feedback", label: "Ledger and Trust Gate" },
];
const TOUR: { screen: Screen; title: string; text: string }[] = [
  { screen: "queue", title: "1. Detect", text: "A baseline model and transparent rules score every transaction. The queue is ranked by risk." },
  { screen: "case", title: "2. Connect", text: "Open a flagged transaction: reason codes, related records, and every event in timestamp order." },
  { screen: "case", title: "3. Evidence, not proof", text: "Drag nodes, hover a link, or expand the second hop. Every link is a lead for the investigator." },
  { screen: "drift", title: "4. Monitor", text: "Move the window split. Window B has no matured labels, so only data change is claimed, never failure." },
  { screen: "case", title: "5. Feedback", text: "The reviewer records an outcome and a note. It lands in the audit ledger instantly." },
  { screen: "gate", title: "6. Trust Gate", text: "A proposed threshold is replayed on reviewed cases and matured labels before anything changes." },
  { screen: "gate", title: "7. A human decides", text: "Approve or reject. Every decision is written to the audit log. Nothing changes automatically." },
];
const C = { navy: "#0B2A43", teal: "#086694", cyan: "#6AE6ED", amber: "#F2A33A", slate: "#3F5B73", blue: "#1B8FC0", coral: "#C8472F" };
function useData<T>(fn: () => Promise<T>, dep: unknown[]) { const [d, s] = useState<T | null>(null); useEffect(() => { let on = true; fn().then((v) => on && s(v)); return () => { on = false; }; }, dep); return d; }
function useCount(v: number) { const [x, setX] = useState(0); useEffect(() => { let f = 0; const t0 = performance.now(); const from = x; const run = (t: number) => { const k = Math.min(1, (t - t0) / 650); setX(Math.round(from + (v - from) * (1 - Math.pow(1 - k, 3)))); if (k < 1) f = requestAnimationFrame(run); }; f = requestAnimationFrame(run); return () => cancelAnimationFrame(f); }, [v]); return x; }
const money = (n: number) => n.toLocaleString("en-IN");
const Ico = ({ n }: { n: string }) => {
  const d: Record<string, string> = { queue: "M4 6h16M4 12h16M4 18h10", case: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm5 12 5 5", drift: "M3 16c3-8 5-8 8-2s5 4 10-8", gate: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M8.5 12l2.5 2.5 4.5-5", play: "M7 4l13 8-13 8z" };
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d[n]} /></svg>;
};
const Pill = ({ children, tone = "teal" }: { children: React.ReactNode; tone?: "teal" | "amber" | "navy" | "outline" | "amberOutline" | "soft" }) => {
  const t = { teal: "bg-teal text-white border-teal", amber: "bg-amber text-navy border-amber", navy: "bg-navy text-white border-navy", outline: "bg-white text-teal border-teal", amberOutline: "bg-white text-navy border-amber", soft: "bg-mist text-slate border-transparent" }[tone];
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-3 py-[3px] text-[13.5px] font-bold ${t}`}>{children}</span>;
};
const BandChip = ({ b }: { b: string }) => <Pill tone={b === "High" ? "amber" : b === "Medium" ? "amberOutline" : "outline"}>{b}</Pill>;
const H = ({ n, children, right }: { n?: number; children: React.ReactNode; right?: React.ReactNode }) => (
  <div className="mb-3 flex items-center gap-2.5 text-[17px] font-bold">{n && <span className="relative inline-flex h-8 w-8 items-center justify-center"><span className="absolute inset-[5px] rotate-45 rounded-[3px] bg-teal" /><span className="relative text-[14px] text-white">{n}</span></span>}{children}<span className="ml-auto">{right}</span></div>
);

export default function App() {
  const [screen, setScreen] = useState<Screen>("queue"); const [sel, setSel] = useState<string | null>(null);
  const [tick, setTick] = useState(0); const [tour, setTour] = useState<number | null>(null); const [toast, setToast] = useState(""); const [q, setQ] = useState("");
  const bump = () => setTick((t) => t + 1);
  const say = (m: string) => { setToast(m); setTimeout(() => setToast(""), 2600); };
  const open = (id: string) => { setSel(id); setScreen("case"); };
  const go = async (s: Screen) => { if (s === "case" && !sel) { const al = await api.getAlerts(); setSel(al[0].id); } setScreen(s); };
  const goTour = async (i: number) => { setTour(i); await go(TOUR[i].screen); };
  const cur = STAGES.findIndex((s) => s.id === screen);
  return (
    <div className="flex h-full">
      <aside className="flex w-[250px] shrink-0 flex-col bg-navy p-5 text-white">
        <div className="mb-9 flex items-center gap-3"><span className="relative inline-block h-10 w-10"><span className="absolute inset-1.5 rotate-45 rounded-[3px] bg-teal" /><span className="absolute inset-[13px] rotate-45 rounded-[2px] bg-cyan" /></span><div><div className="text-[20px] font-bold leading-none">FinShield AI</div><div className="mt-1 text-[12.5px] text-cyan">Financial crime intelligence</div></div></div>
        <div className="mb-2 text-[12px] uppercase tracking-[2px] text-white/50">Workflow</div>
        <nav className="flex flex-col gap-1.5">{STAGES.map((s, i) => (
          <button key={s.id} onClick={() => go(s.id)} className={`group relative flex items-center gap-3 rounded-xl px-3.5 py-3 text-left transition ${screen === s.id ? "bg-white/12 text-white" : "text-white/70 hover:bg-white/8 hover:text-white"}`}>
            {screen === s.id && <span className="absolute left-0 top-2 bottom-2 w-1 rounded-full bg-amber" />}
            <span className={screen === s.id ? "text-amber" : "text-cyan"}><Ico n={s.id} /></span>
            <span><span className="block text-[11.5px] font-bold uppercase tracking-wider text-white/50">{i + 1} · {s.stage}</span><span className="block text-[15px] font-bold leading-tight">{s.label}</span></span>
          </button>))}</nav>
        <div className="mt-auto space-y-2.5">
          <button onClick={() => goTour(0)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber px-3 py-3 text-[15px] font-bold text-navy shadow-lg transition hover:brightness-105"><Ico n="play" />Guided demo</button>
          <button onClick={async () => { await api.resetDemo(); setSel(null); setScreen("queue"); setTour(null); bump(); say("Demo reset"); }} className="w-full rounded-xl border border-white/30 px-3 py-2 text-[14px] font-bold text-white/90 hover:bg-white/10">Reset demo</button>
          <div className="rounded-xl bg-white/8 p-3 text-[12.5px] leading-snug text-white/70">A person decides every consequential step. Nothing changes automatically.</div>
        </div>
      </aside>
      <main className="relative flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-5 px-8 pt-5 pb-2">
          <div><h1 className="text-[27px] font-bold leading-none">{STAGES[cur].label}</h1><div className="mt-1 text-[13.5px] text-slate">Stage {cur + 1} of 4 · {STAGES[cur].stage}</div></div>
          <div className="ml-8 hidden items-center gap-1.5 xl:flex">{STAGES.map((s, i) => (<div key={s.id} className="flex items-center gap-1.5"><button onClick={() => go(s.id)} className={`rounded-full px-3 py-1 text-[13px] font-bold transition ${i === cur ? "bg-navy text-white" : i < cur ? "bg-teal/15 text-teal" : "bg-white text-slate border border-[#CFE0EC]"}`}>{s.stage}</button>{i < 3 && <span className="h-[2px] w-5 rounded bg-[#B9D0E0]" />}</div>))}</div>
          <div className="ml-auto flex items-center gap-3"><input value={q} onChange={(e) => { setQ(e.target.value); if (screen !== "queue") setScreen("queue"); }} placeholder="Search alert id" className="w-44 rounded-full border border-[#CFE0EC] bg-white px-4 py-1.5 text-[14px] outline-none focus:border-teal" /><Pill tone="outline">Synthetic demo data</Pill><Pill tone="navy">Reviewer: Investigator</Pill></div>
        </header>
        <div key={screen + (sel ?? "")} className="fade-up min-h-0 flex-1 overflow-hidden px-8 pb-2 pt-3">
          {screen === "queue" && <Queue tick={tick} open={open} q={q} />}
          {screen === "case" && sel && <Case id={sel} tick={tick} onSaved={(m) => { bump(); say(m); }} />}
          {screen === "drift" && <Drift />}
          {screen === "gate" && <Gate tick={tick} onChange={(m) => { bump(); say(m); }} />}
        </div>
        <footer className="px-8 py-2.5 text-[12.5px] text-slate">An anomaly, a graph link or a drift signal is a reason to investigate, never proof of financial crime.</footer>
        {toast && <div className="fade-up absolute bottom-12 right-8 z-20 rounded-xl bg-navy px-5 py-3 text-[14.5px] font-bold text-white shadow-xl"><span className="mr-2 text-amber">&#9670;</span>{toast}</div>}
        {tour !== null && (
          <div className="fade-up absolute bottom-12 left-1/2 z-30 w-[640px] -translate-x-1/2 rounded-2xl border border-amber bg-navy p-5 text-white shadow-2xl">
            <div className="flex items-center gap-2"><span className="text-[19px] font-bold text-amber">{TOUR[tour].title}</span><button onClick={() => setTour(null)} className="ml-auto text-[13px] text-white/60 hover:text-white">Close</button></div>
            <p className="mt-1.5 text-[15.5px] leading-snug text-white/90">{TOUR[tour].text}</p>
            <div className="mt-3 flex items-center gap-2">{TOUR.map((_, i) => <span key={i} className={`h-2 rounded-full transition-all ${i === tour ? "w-7 bg-amber" : "w-2 bg-white/30"}`} />)}
              <div className="ml-auto flex gap-2"><button disabled={tour === 0} onClick={() => goTour(tour - 1)} className="rounded-lg border border-white/30 px-4 py-1.5 text-[14px] font-bold disabled:opacity-30">Back</button><button onClick={() => (tour === TOUR.length - 1 ? setTour(null) : goTour(tour + 1))} className="rounded-lg bg-amber px-5 py-1.5 text-[14px] font-bold text-navy">{tour === TOUR.length - 1 ? "Finish" : "Next"}</button></div></div>
          </div>)}
      </main>
    </div>
  );
}

function Kpi({ label, value, data, color, sub }: { label: string; value: number; data: { v: number }[]; color: string; sub: string }) {
  const n = useCount(value);
  return (<div className="card relative overflow-hidden p-4"><div className="text-[13px] font-bold uppercase tracking-wider text-slate">{label}</div><div className="mt-1 text-[34px] font-bold leading-none">{n}</div><div className="mt-1 text-[13px] text-slate">{sub}</div>
    <div className="absolute right-2 top-3 h-12 w-[38%]"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data}><defs><linearGradient id={"g" + label.replace(/ /g, "")} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={0.45} /><stop offset="100%" stopColor={color} stopOpacity={0} /></linearGradient></defs><Area type="monotone" dataKey="v" stroke={color} strokeWidth={2} fill={`url(#g${label.replace(/ /g, "")})`} isAnimationActive={false} /></AreaChart></ResponsiveContainer></div></div>);
}

function Queue({ tick, open, q }: { tick: number; open: (id: string) => void; q: string }) {
  const al = useData<Alert[]>(api.getAlerts, [tick]); const lg = useData<Ledger>(api.getLedger, [tick]); const th = useData<number>(api.getThreshold, [tick]); const sc = useData<number[]>(api.getScores, []);
  const [bandF, setBandF] = useState("All"); const [live, setLive] = useState<{ id: string; type: string; amount: number; score: number }[]>([]);
  useEffect(() => { let i = 0; const t = setInterval(() => { i++; setLive((l) => [{ id: `TX-${2000 + i + Math.floor(Math.random() * 90)}`, type: Math.random() > 0.5 ? "TRANSFER" : "CASH_OUT", amount: Math.round(Math.exp(7 + Math.random() * 5)), score: Math.round((0.15 + Math.random() * 0.84) * 100) / 100 }, ...l].slice(0, 7)); }, 1300); return () => clearInterval(t); }, []);
  if (!al || !lg || th === null || !sc) return null;
  const list = al.filter((a) => (bandF === "All" || a.band === bandF) && a.id.toLowerCase().includes(q.toLowerCase()));
  const spark = (k: number) => Array.from({ length: 10 }, (_, i) => ({ v: 4 + ((i * 7 + k * 5) % 9) + i * (k === 2 ? 0.8 : 0.3) }));
  const bins = Array.from({ length: 10 }, (_, i) => { const lo = 0.5 + i * 0.05; return { b: lo.toFixed(2), n: sc.filter((x) => x >= lo && x < lo + 0.05).length, hot: lo + 0.0001 >= th }; });
  return (
    <div className="grid h-full grid-cols-[1fr_350px] gap-5">
      <div className="flex min-h-0 flex-col gap-4">
        <div className="grid grid-cols-4 gap-4"><Kpi label="In queue" value={al.length} data={spark(1)} color={C.teal} sub="above threshold" /><Kpi label="Awaiting review" value={al.filter((a) => a.status === "New").length} data={spark(2)} color={C.amber} sub="needs a person" /><Kpi label="Reviewed" value={lg.total} data={spark(3)} color={C.blue} sub="in the audit ledger" /><div className="card p-4"><div className="text-[13px] font-bold uppercase tracking-wider text-slate">Threshold</div><div className="mt-1 text-[34px] font-bold leading-none">{th.toFixed(2)}</div><div className="mt-1 text-[13px] text-slate">changed only via Trust Gate</div></div></div>
        <div className="card flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[#E3EDF4] px-5 py-3"><span className="mr-2 text-[17px] font-bold">Flagged transactions</span>{["All", "High", "Medium", "Low"].map((b) => <button key={b} onClick={() => setBandF(b)} className={`rounded-full border px-3.5 py-1 text-[13.5px] font-bold transition ${bandF === b ? "border-navy bg-navy text-white" : "border-[#CFE0EC] text-slate hover:bg-mist"}`}>{b}</button>)}<span className="ml-auto text-[13px] text-slate">{list.length} shown · click a row to open the case</span></div>
          <div className="min-h-0 flex-1 overflow-auto"><table className="w-full text-left text-[15px]"><thead className="sticky top-0 bg-mist text-[12.5px] uppercase tracking-wider text-slate"><tr>{["Alert", "Step", "Type", "Amount", "Risk", "Band", "Status"].map((h) => <th key={h} className="px-5 py-2.5">{h}</th>)}</tr></thead>
            <tbody>{list.slice(0, 9).map((a) => (<tr key={a.id} onClick={() => open(a.id)} className="group cursor-pointer border-t border-[#E3EDF4] transition hover:bg-ice/70"><td className="px-5 py-[9px] font-bold text-teal group-hover:underline">{a.id}</td><td className="px-5">{a.step}</td><td className="px-5">{a.type}</td><td className="px-5">{money(a.amount)}</td>
              <td className="px-5"><div className="flex items-center gap-2"><div className="h-2 w-20 rounded-full bg-mist"><div className="h-2 rounded-full" style={{ width: `${a.riskScore * 100}%`, background: a.band === "High" ? C.amber : C.blue }} /></div><span className="w-9 text-[14px] font-bold">{a.riskScore.toFixed(2)}</span></div></td>
              <td className="px-5"><BandChip b={a.band} /></td><td className="px-5">{a.status === "Reviewed" ? <Pill tone="teal">Reviewed</Pill> : <Pill tone="outline">New</Pill>}</td></tr>))}</tbody></table></div>
        </div>
      </div>
      <div className="flex min-h-0 flex-col gap-4">
        <div className="card min-h-0 flex-1 overflow-hidden p-4"><H n={1} right={<Pill tone="soft">simulated</Pill>}>Live scoring</H>
          <div className="space-y-1.5">{live.map((t) => (<div key={t.id} className={`fade-up flex items-center gap-2 rounded-xl px-3 py-2 text-[13.5px] ${t.score >= th ? "bg-amber/20" : "bg-mist/70"}`}>{t.score >= th ? <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber opacity-75" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber" /></span> : <span className="h-2.5 w-2.5 rounded-full bg-blue/50" />}<b className="w-[68px]">{t.id}</b><span className="flex-1 text-slate">{t.type === "TRANSFER" ? "Transfer" : "Cash-out"} {money(t.amount)}</span><b>{t.score.toFixed(2)}</b></div>))}</div></div>
        <div className="card p-4"><H>Score distribution</H><div className="h-[150px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={bins} margin={{ top: 4, right: 4, left: -22, bottom: 0 }}><XAxis dataKey="b" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} allowDecimals={false} /><Bar dataKey="n" radius={[4, 4, 0, 0]}>{bins.map((b, i) => <Cell key={i} fill={b.hot ? C.amber : "#B9D0E0"} />)}</Bar></BarChart></ResponsiveContainer></div><div className="text-[12.5px] text-slate">Amber bars are at or above the current threshold ({th.toFixed(2)}).</div></div>
      </div>
    </div>
  );
}

type NodeD = { key: string; id: string; kind: string; label?: string; x: number; y: number; parent?: string; r: number };
function Graph({ c, selNode, setSelNode, hop }: { c: CaseDetail; selNode: string | null; setSelNode: (s: string | null) => void; hop: boolean }) {
  const mk = (): NodeD[] => {
    const base = [[110, 70], [490, 70], [110, 330], [490, 330]];
    const n: NodeD[] = c.links.map((l, i) => ({ key: l.id, id: l.id, kind: l.kind, label: l.label, x: base[i][0], y: base[i][1], r: 26 }));
    c.hop2.forEach((h, i) => { const p = n.find((x) => x.id === h.parent)!; n.push({ key: h.id, id: h.id, kind: h.kind, label: h.label, parent: h.parent, x: p.x + (p.x < 300 ? -55 : 55), y: p.y + (p.y < 200 ? 85 : -85) + (i - 1) * 12, r: 19 }); });
    return n;
  };
  const [nodes, setNodes] = useState<NodeD[]>(mk()); const [hov, setHov] = useState<string | null>(null); const drag = useRef<string | null>(null); const svg = useRef<SVGSVGElement>(null);
  useEffect(() => { setNodes(mk()); }, [c.alert.id]);
  const cx = 300, cy = 200; const col: Record<string, string> = { account: C.teal, device: C.blue, merchant: C.slate };
  const move = (e: React.PointerEvent) => { if (!drag.current || !svg.current) return; const pt = svg.current.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const p = pt.matrixTransform(svg.current.getScreenCTM()!.inverse()); setNodes((ns) => ns.map((n) => (n.key === drag.current ? { ...n, x: Math.max(30, Math.min(570, p.x)), y: Math.max(30, Math.min(370, p.y)) } : n))); };
  const vis = nodes.filter((n) => hop || !n.parent);
  const info = vis.find((n) => n.id === (hov || selNode));
  const lk = c.links.find((l) => l.id === info?.id);
  return (
    <div className="flex h-full flex-col">
      <svg ref={svg} viewBox="0 0 600 400" className="min-h-0 flex-1 touch-none select-none" onPointerMove={move} onPointerUp={() => (drag.current = null)} onPointerLeave={() => (drag.current = null)}>
        <defs><radialGradient id="cg"><stop offset="0%" stopColor="#F2A33A" /><stop offset="100%" stopColor="#E08A1A" /></radialGradient></defs>
        {vis.map((n) => { const p = n.parent ? vis.find((x) => x.id === n.parent)! : { x: cx, y: cy }; const strong = !n.parent && c.links.find((l) => l.id === n.id)?.strength === "strong"; const on = hov === n.id || selNode === n.id; return <line key={"e" + n.key} x1={p.x} y1={p.y} x2={n.x} y2={n.y} stroke={n.parent ? "#9FB8CA" : C.amber} strokeWidth={on ? 6 : strong ? 4.5 : 2.5} strokeDasharray={strong || n.parent ? "" : "8 6"} opacity={on || !selNode ? 1 : 0.45} />; })}
        <circle cx={cx} cy={cy} r="46" fill="none" stroke={C.amber} strokeWidth="2" opacity="0.5"><animate attributeName="r" values="38;58;38" dur="2.6s" repeatCount="indefinite" /><animate attributeName="opacity" values="0.7;0;0.7" dur="2.6s" repeatCount="indefinite" /></circle>
        <circle cx={cx} cy={cy} r="38" fill="url(#cg)" stroke="#fff" strokeWidth="4" /><text x={cx} y={cy - 2} textAnchor="middle" fontSize="12" fontWeight="700" fill={C.navy}>FLAGGED</text><text x={cx} y={cy + 13} textAnchor="middle" fontSize="11.5" fontWeight="700" fill={C.navy}>{c.alert.id}</text>
        {vis.map((n) => (<g key={n.key} onPointerDown={(e) => { drag.current = n.key; (e.target as Element).setPointerCapture?.(e.pointerId); setSelNode(n.id); }} onPointerEnter={() => setHov(n.id)} onPointerLeave={() => setHov(null)} style={{ cursor: "grab" }}>
          <circle cx={n.x} cy={n.y} r={n.r + (selNode === n.id || hov === n.id ? 5 : 0)} fill={col[n.kind]} stroke="#fff" strokeWidth="3.5" /><text x={n.x} y={n.y + 4.5} textAnchor="middle" fontSize={n.r > 20 ? 12 : 10.5} fontWeight="700" fill="#fff" pointerEvents="none">{n.kind === "account" ? "ACC" : n.kind === "device" ? "DEV" : "MER"}</text>
          <text x={n.x} y={n.y + n.r + 17} textAnchor="middle" fontSize="12.5" fontWeight="700" fill={C.navy} pointerEvents="none">{n.id}</text></g>))}
      </svg>
      <div className="flex h-[46px] items-center gap-3 rounded-xl bg-mist px-4 text-[13.5px]">{info ? <><b>{info.id}</b><Pill tone={lk?.strength === "strong" ? "amber" : "soft"}>{lk ? lk.strength + " link" : "second hop"}</Pill><span className="text-slate">{info.label}. Evidence for the investigator, not proof.</span></> : <span className="text-slate">Hover or drag a node. Solid links are strong evidence, dashed links are weak.</span>}</div>
    </div>
  );
}

function Case({ id, tick, onSaved }: { id: string; tick: number; onSaved: (m: string) => void }) {
  const c = useData<CaseDetail>(() => api.getCase(id), [id, tick]);
  const [out, setOut] = useState<Outcome | null>(null); const [note, setNote] = useState(""); const [selNode, setSelNode] = useState<string | null>(null); const [hop, setHop] = useState(false);
  useEffect(() => { if (c?.review) { setOut(c.review.outcome); setNote(c.review.note); } else { setOut(null); setNote(""); } }, [id, c?.review?.outcome]);
  if (!c) return null; const a = c.alert; const outcomes: Outcome[] = ["Suspicious", "Likely legitimate", "Needs review"];
  return (
    <div className="grid h-full grid-cols-[1.15fr_1fr] grid-rows-[auto_1fr] gap-4">
      <div className="card col-span-2 flex items-center gap-9 px-6 py-3.5">
        <div><div className="text-[12px] font-bold uppercase tracking-wider text-slate">Flagged transaction</div><div className="text-[25px] font-bold leading-tight text-teal">{a.id}</div></div>
        {[["Type", a.type], ["Amount", money(a.amount)], ["Step (hour)", String(a.step)], ["Risk score", a.riskScore.toFixed(2)]].map(([k, v]) => <div key={k}><div className="text-[12px] font-bold uppercase tracking-wider text-slate">{k}</div><div className="text-[20px] font-bold">{v}</div></div>)}
        <div className="ml-auto flex items-center gap-2"><BandChip b={a.band} />{a.status === "Reviewed" && <Pill tone="teal">Reviewed</Pill>}<Pill tone="outline">Links are evidence, not proof</Pill></div>
      </div>
      <div className="card flex min-h-0 flex-col p-4"><H n={2} right={<button onClick={() => setHop(!hop)} className={`rounded-full border px-3.5 py-1 text-[13px] font-bold transition ${hop ? "border-navy bg-navy text-white" : "border-teal text-teal hover:bg-mist"}`}>{hop ? "Hide second hop" : "Expand second hop"}</button>}>Related records</H><div className="min-h-0 flex-1"><Graph c={c} selNode={selNode} setSelNode={setSelNode} hop={hop} /></div></div>
      <div className="flex min-h-0 flex-col gap-4">
        <div className="card p-4"><H n={1} right={<span className="text-[12px] font-normal text-slate">relative influence, illustrative</span>}>Why flagged</H>
          {c.reasons.map((r) => (<div key={r.text} className="mb-2.5"><div className="mb-1 flex justify-between gap-3 text-[14.5px]"><span>{r.text}</span><b>{r.weight}%</b></div><div className="h-2 rounded-full bg-mist"><div className="h-2 rounded-full bg-amber transition-all duration-700" style={{ width: `${r.weight * 1.6}%` }} /></div></div>))}</div>
        <div className="card min-h-0 flex-1 overflow-hidden p-4"><H>Events in timestamp order</H>
          <div className="relative space-y-1.5 pl-5"><span className="absolute bottom-2 left-[7px] top-2 w-[2px] bg-[#CFE0EC]" />{c.events.map((e, i) => (<div key={i} onMouseEnter={() => setSelNode(e.flagged ? null : e.to)} className={`relative flex items-center gap-3 rounded-lg px-3 py-1.5 text-[14px] ${e.flagged ? "bg-amber/25 font-bold" : selNode === e.to ? "bg-ice" : ""}`}><span className={`absolute -left-[18px] h-3 w-3 rounded-full border-2 border-white ${e.flagged ? "bg-amber" : "bg-teal"}`} /><span className="w-10 font-bold text-slate">{e.step}</span><span className="w-[84px]">{e.type}</span><span className="w-[72px]">{money(e.amount)}</span><span className="text-slate">{e.from} to {e.to}</span></div>))}</div></div>
        <div className="card p-4"><H n={4}>Record outcome</H>
          <div className="mb-3 flex gap-2">{outcomes.map((o) => <button key={o} onClick={() => setOut(o)} className={`rounded-full border px-4 py-1.5 text-[14px] font-bold transition ${out === o ? "border-navy bg-navy text-white" : "border-teal text-teal hover:bg-mist"}`}>{o}</button>)}</div>
          <div className="flex gap-3"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reviewer note" className="flex-1 rounded-xl border border-[#CFE0EC] px-3 py-2 text-[15px] outline-none focus:border-teal" /><button disabled={!out} onClick={async () => { await api.saveOutcome(id, out!, note); onSaved(`${id} saved as "${out}". Ledger updated.`); }} className="rounded-xl bg-teal px-5 py-2 text-[15px] font-bold text-white transition hover:brightness-110 disabled:opacity-40">Save to ledger</button></div></div>
      </div>
    </div>
  );
}

function Gauge({ v }: { v: number }) {
  const pt = (a: number, r: number) => [150 + r * Math.cos(Math.PI - a), 140 - r * Math.sin(Math.PI - a)];
  const arc = (a0: number, a1: number, col: string) => { const [x0, y0] = pt(a0, 105), [x1, y1] = pt(a1, 105); return <path d={`M${x0} ${y0} A105 105 0 0 1 ${x1} ${y1}`} stroke={col} strokeWidth="18" fill="none" />; };
  const ang = (Math.min(v, 0.5) / 0.5) * Math.PI; const [nx, ny] = pt(ang, 88);
  return (<svg viewBox="0 0 300 165" className="w-full">{arc(0, 0.2 * Math.PI, C.teal)}{arc(0.2 * Math.PI, 0.5 * Math.PI, C.amber)}{arc(0.5 * Math.PI, Math.PI, C.coral)}
    <line x1="150" y1="140" x2={nx} y2={ny} stroke={C.navy} strokeWidth="5" strokeLinecap="round" style={{ transition: "all .5s" }} /><circle cx="150" cy="140" r="9" fill={C.navy} />
    <text x="40" y="160" fontSize="12" fill={C.slate}>0.10</text><text x="136" y="14" fontSize="12" fill={C.slate}>0.25</text><text x="248" y="160" fontSize="12" fill={C.slate}>0.50+</text></svg>);
}

function Drift() {
  const [f, setF] = useState<"amount" | "frequency" | "alertRate">("amount"); const [split, setSplit] = useState(400); const [checks, setChecks] = useState<Record<string, boolean>>({}); const [tip, setTip] = useState(false);
  const d = useData<DriftResult>(() => api.getDrift(f, split), [f, split]);
  if (!d) return null; const rec = d.status === "Review recommended";
  const causes = ["Seasonality (festival or salary cycle)", "New product or service launched", "Sampling or window size effect", "Data quality or logging change"];
  const pct = (s: number) => `${(s / d.maxStep) * 100}%`;
  return (
    <div className="grid h-full grid-cols-[1.55fr_1fr] gap-4">
      <div className="flex min-h-0 flex-col gap-4">
        <div className="card flex items-center gap-3 px-5 py-3"><span className="text-[15px] font-bold">Feature</span>{([["amount", "Amount"], ["frequency", "Frequency"], ["alertRate", "Alert rate"]] as const).map(([k, l]) => <button key={k} onClick={() => setF(k)} className={`rounded-full border px-4 py-1.5 text-[14px] font-bold transition ${f === k ? "border-navy bg-navy text-white" : "border-teal text-teal hover:bg-mist"}`}>{l}</button>)}
          <span className="ml-auto text-[14px] font-bold">Window split: step {split}</span><input type="range" min={200} max={600} step={10} value={split} onChange={(e) => setSplit(parseInt(e.target.value))} className="w-44 accent-[#086694]" /></div>
        <div className="card min-h-0 flex-[1.2] p-4"><H n={3} right={<span className="text-[13px] font-normal text-slate">median {d.unit} per period</span>}>Behaviour over time</H>
          <div className="h-[calc(100%-38px)]"><ResponsiveContainer width="100%" height="100%"><LineChart data={d.trend} margin={{ top: 6, right: 14, left: -8, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#E3EDF4" /><XAxis dataKey="step" type="number" domain={[0, 744]} ticks={[0, 124, 248, 372, 496, 620, 744]} tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} /><Tooltip />
            <ReferenceArea x1={0} x2={split} fill={C.blue} fillOpacity={0.08} label={{ value: "Window A", fontSize: 13, fill: C.blue }} /><ReferenceArea x1={split} x2={744} fill={C.amber} fillOpacity={0.13} label={{ value: "Window B", fontSize: 13, fill: "#9A6200" }} /><ReferenceLine x={d.cutoff} stroke={C.navy} strokeDasharray="5 4" label={{ value: "labels matured up to here", fontSize: 12, fill: C.navy, position: "insideTopRight" }} />
            <Line type="monotone" dataKey="value" stroke={C.teal} strokeWidth={3} dot={{ r: 4, fill: C.teal }} isAnimationActive={false} /></LineChart></ResponsiveContainer></div></div>
        <div className="card min-h-0 flex-1 p-4"><div className="mb-1 text-[16px] font-bold">Distribution shift (quantiles of window A)</div><div className="h-[calc(100%-26px)]"><ResponsiveContainer width="100%" height="100%"><BarChart data={d.bins} margin={{ top: 4, right: 10, left: -16, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#E3EDF4" /><XAxis dataKey="bin" tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} unit="%" /><Tooltip /><Legend wrapperStyle={{ fontSize: 13 }} /><Bar dataKey="A" name="Window A" fill={C.blue} radius={[4, 4, 0, 0]} /><Bar dataKey="B" name="Window B" fill={C.amber} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></div>
      </div>
      <div className="flex min-h-0 flex-col gap-4">
        <div className="card p-4"><H right={<Pill tone={rec ? "amber" : "outline"}>{d.status}</Pill>}>Drift signal</H><div className="mx-auto w-[78%]"><Gauge v={d.psi} /></div>
          <div className="-mt-1 grid grid-cols-2 gap-3 text-center"><div className="rounded-xl bg-mist py-2"><div className="text-[12px] font-bold uppercase tracking-wider text-slate">PSI</div><div className="text-[26px] font-bold leading-none">{d.psi.toFixed(2)}</div></div><div className="rounded-xl bg-mist py-2"><div className="text-[12px] font-bold uppercase tracking-wider text-slate">KS</div><div className="text-[26px] font-bold leading-none">{d.ks.toFixed(2)}</div></div></div><div className="mt-2 text-center text-[12.5px] text-slate">A reason to look, not a verdict.</div></div>
        <div className="card p-4"><H>Label maturity</H>
          <div className="relative h-7 overflow-hidden rounded-full bg-[repeating-linear-gradient(45deg,#F8D9A6,#F8D9A6_6px,#FBE8C6_6px,#FBE8C6_12px)]"><div className="h-full bg-teal" style={{ width: pct(d.cutoff) }} /><div className="absolute top-0 h-full w-[3px] bg-navy" style={{ left: pct(split) }} /></div>
          <div className="mt-1 flex justify-between text-[12px] text-slate"><span>step 0</span><span>teal: confirmed labels</span><span>744</span></div>
          <div className="mt-2 flex gap-2 text-[13px]"><Pill tone={d.labelsMaturedA ? "teal" : "amberOutline"}>A: {d.labelsMaturedA ? "matured" : "partly matured"}</Pill><Pill tone="amberOutline">B: not matured</Pill></div>
          <button onClick={() => { setTip(true); setTimeout(() => setTip(false), 2400); }} className="mt-3 w-full rounded-xl border border-[#CFE0EC] px-3 py-2 text-[14px] font-bold text-slate">Compare model performance</button>{tip && <div className="fade-up mt-1.5 rounded-lg bg-amber/25 px-3 py-1.5 text-[13px] font-bold">Not available: labels in window B have not matured. Data change only.</div>}</div>
        <div className="card min-h-0 flex-1 p-4"><H>Possible benign causes</H>{causes.map((c) => <label key={c} className="mb-2 flex cursor-pointer items-center gap-3 text-[14.5px]"><input type="checkbox" checked={!!checks[c]} onChange={() => setChecks({ ...checks, [c]: !checks[c] })} className="h-5 w-5 accent-[#086694]" />{c}</label>)}</div>
      </div>
    </div>
  );
}

function Delta({ label, before, after, goodWhenDown }: { label: string; before: number; after: number; goodWhenDown?: boolean }) {
  const d = after - before; const good = d === 0 ? null : goodWhenDown ? d < 0 : d > 0;
  return (<div className="rounded-xl bg-mist p-3"><div className="text-[12.5px] font-bold uppercase tracking-wider text-slate">{label}</div><div className="mt-1 flex items-end gap-2"><span className="text-[30px] font-bold leading-none">{after}</span><span className="pb-0.5 text-[13px] text-slate">from {before}</span><span className={`ml-auto rounded-full px-2 py-0.5 text-[13px] font-bold ${good === null ? "bg-white text-slate" : good ? "bg-teal/15 text-teal" : "bg-amber/30 text-navy"}`}>{d > 0 ? "+" : ""}{d}</span></div></div>);
}

function Gate({ tick, onChange }: { tick: number; onChange: (m: string) => void }) {
  const lg = useData<Ledger>(api.getLedger, [tick]); const cur = useData<number>(api.getThreshold, [tick]); const curve = useData<CurvePoint[]>(api.getCurve, [tick]);
  const [t, setT] = useState(0.8); const rp = useData<Replay>(() => api.replayThreshold(t), [t, tick]); const log = useData<AuditEntry[]>(api.getAuditLog, [tick]);
  if (!lg || !rp || !log || cur === null || !curve) return null;
  const dMissed = rp.before.caught - rp.after.caught, dFalse = rp.before.falseAlerts - rp.after.falseAlerts;
  const pie = [{ name: "Suspicious", v: lg.counts.Suspicious, c: C.amber }, { name: "Likely legitimate", v: lg.counts["Likely legitimate"], c: C.teal }, { name: "Needs review", v: lg.counts["Needs review"], c: C.slate }];
  return (
    <div className="grid h-full grid-cols-[1fr_1.45fr] gap-4">
      <div className="flex min-h-0 flex-col gap-4">
        <div className="card p-4"><H n={1} right={<span className="text-[13px] font-normal text-slate">{lg.total} reviewed cases</span>}>Review ledger</H>
          <div className="flex items-center gap-4"><div className="relative h-[140px] w-[140px]"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={pie} dataKey="v" innerRadius={42} outerRadius={64} paddingAngle={3} stroke="none">{pie.map((p, i) => <Cell key={i} fill={p.c} />)}</Pie></PieChart></ResponsiveContainer><div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><b className="text-[26px] leading-none">{lg.total}</b><span className="text-[11px] text-slate">cases</span></div></div>
            <div className="space-y-2 text-[14px]">{pie.map((p) => <div key={p.name} className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm" style={{ background: p.c }} /><span className="w-[120px]">{p.name}</span><b>{p.v}</b></div>)}</div></div></div>
        <div className="card min-h-0 flex-1 p-4"><H>Alert precision by risk band</H><div className="mb-2 -mt-2 text-[12.5px] text-slate">Reviewed cases only. Indicative, small sample.</div>
          {lg.byBand.map((b) => { const p = b.n ? Math.round((b.suspicious / b.n) * 100) : 0; return (<div key={b.band} className="mb-3.5"><div className="mb-1 flex items-center justify-between"><BandChip b={b.band} /><span className="text-[15px] font-bold">{b.n ? `${p}%` : "n/a"} <span className="font-normal text-slate">(n = {b.n})</span></span></div><div className="h-3 rounded-full bg-mist"><div className="h-3 rounded-full bg-teal transition-all duration-700" style={{ width: `${p}%` }} /></div></div>); })}</div>
      </div>
      <div className="flex min-h-0 flex-col gap-4">
        <div className="card p-4"><H n={2} right={<span className="text-[13px] font-normal text-slate">current threshold <b className="text-navy">{cur.toFixed(2)}</b></span>}>Trust Gate</H>
          <div className="mb-2 flex items-center gap-4"><span className="text-[14px] font-bold">Proposed</span><input type="range" min={0.5} max={0.95} step={0.01} value={t} onChange={(e) => setT(parseFloat(e.target.value))} className="flex-1 accent-[#086694]" /><span className="w-14 text-right text-[24px] font-bold">{t.toFixed(2)}</span></div>
          <div className="h-[150px]"><ResponsiveContainer width="100%" height="100%"><LineChart data={curve} margin={{ top: 6, right: 10, left: -18, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#E3EDF4" /><XAxis dataKey="t" type="number" domain={[0.5, 0.95]} tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} /><Tooltip /><Legend wrapperStyle={{ fontSize: 12.5 }} /><ReferenceLine x={cur} stroke={C.navy} strokeDasharray="5 4" /><ReferenceLine x={t} stroke={C.amber} strokeWidth={3} />
            <Line dataKey="alerts" name="Alerts" stroke={C.blue} strokeWidth={2.5} dot={false} isAnimationActive={false} /><Line dataKey="caught" name="Fraud caught" stroke={C.teal} strokeWidth={2.5} dot={false} isAnimationActive={false} /><Line dataKey="falseAlerts" name="False alerts" stroke={C.amber} strokeWidth={2.5} dot={false} isAnimationActive={false} /></LineChart></ResponsiveContainer></div>
          <div className="mt-2 grid grid-cols-3 gap-3"><Delta label="Alerts" before={rp.before.alerts} after={rp.after.alerts} goodWhenDown /><Delta label="Fraud caught" before={rp.before.caught} after={rp.after.caught} /><Delta label="False alerts" before={rp.before.falseAlerts} after={rp.after.falseAlerts} goodWhenDown /></div>
          <div className="mt-3 rounded-xl bg-ice p-3 text-[14px] leading-snug"><b>Rationale:</b> removes {Math.max(dFalse, 0)} false alerts and {dMissed > 0 ? `misses ${dMissed} confirmed fraud case${dMissed > 1 ? "s" : ""}` : "keeps every confirmed fraud case"}. <b>Limits:</b> replayed on {rp.n} cases with matured labels; recent windows are excluded.</div>
          <div className="mt-3 flex items-center gap-3"><button onClick={async () => { await api.approveThreshold(t); onChange(`Threshold set to ${t.toFixed(2)}. Logged in the audit trail.`); }} className="rounded-xl bg-navy px-7 py-2.5 text-[15px] font-bold text-white transition hover:brightness-125">Approve</button><button onClick={async () => { await api.rejectThreshold(t); onChange("Proposal rejected. Threshold unchanged."); }} className="rounded-xl border-2 border-navy px-7 py-2 text-[15px] font-bold text-navy hover:bg-mist">Reject</button><span className="ml-auto text-[12.5px] text-slate">Challenger models: <b>extension, not implemented</b></span></div></div>
        <div className="card min-h-0 flex-1 overflow-hidden p-4"><H>Audit log</H>{log.length === 0 ? <div className="text-[14px] text-slate">No decisions yet. Approvals and rejections are recorded here.</div> : log.slice(0, 3).map((e, i) => <div key={i} className="fade-up mb-2 flex gap-3 rounded-xl bg-mist px-3 py-2 text-[14px]"><b className="text-teal">{e.at}</b><span><b>{e.role}:</b> {e.text}</span></div>)}</div>
      </div>
    </div>
  );
}
