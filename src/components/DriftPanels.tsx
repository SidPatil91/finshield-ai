import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { DriftBin, DriftResult } from "../types";
import type { DriftFeature } from "../hooks/useDrift";
import { Gauge } from "./Gauge";
import { C, H, Pill } from "./ui";

const FEATURES: readonly [DriftFeature, string][] = [["amount", "Amount"], ["frequency", "Frequency"], ["alertRate", "Alert rate"]];
const CAUSES = ["Seasonality (festival or salary cycle)", "New product or service launched", "Sampling or window size effect", "Data quality or logging change"];

export function DriftControls({ feature, onFeatureChange, split, onSplitChange }: { feature: DriftFeature; onFeatureChange: (f: DriftFeature) => void; split: number; onSplitChange: (s: number) => void }) {
  return (
    <div className="card flex items-center gap-3 px-5 py-3"><span className="text-[15px] font-bold">Feature</span>{FEATURES.map(([k, l]) => <button key={k} onClick={() => onFeatureChange(k)} className={`rounded-full border px-4 py-1.5 text-[14px] font-bold transition ${feature === k ? "border-navy bg-navy text-white" : "border-teal text-teal hover:bg-mist"}`}>{l}</button>)}
      <span className="ml-auto text-[14px] font-bold">Window split: step {split}</span><input type="range" min={200} max={600} step={10} value={split} onChange={(e) => onSplitChange(parseInt(e.target.value))} className="w-44 accent-[#086694]" /></div>
  );
}

export function DriftTrendCard({ d, split }: { d: DriftResult; split: number }) {
  return (
    <div className="card min-h-0 flex-[1.2] p-4"><H n={3} right={<span className="text-[13px] font-normal text-slate">median {d.unit} per period</span>}>Behaviour over time</H>
      <div className="h-[calc(100%-38px)]"><ResponsiveContainer width="100%" height="100%"><LineChart data={d.trend} margin={{ top: 6, right: 14, left: -8, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#E3EDF4" /><XAxis dataKey="step" type="number" domain={[0, 744]} ticks={[0, 124, 248, 372, 496, 620, 744]} tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} /><Tooltip />
        <ReferenceArea x1={0} x2={split} fill={C.blue} fillOpacity={0.08} label={{ value: "Window A", fontSize: 13, fill: C.blue }} /><ReferenceArea x1={split} x2={744} fill={C.amber} fillOpacity={0.13} label={{ value: "Window B", fontSize: 13, fill: "#9A6200" }} /><ReferenceLine x={d.cutoff} stroke={C.navy} strokeDasharray="5 4" label={{ value: "labels matured up to here", fontSize: 12, fill: C.navy, position: "insideTopRight" }} />
        <Line type="monotone" dataKey="value" stroke={C.teal} strokeWidth={3} dot={{ r: 4, fill: C.teal }} isAnimationActive={false} /></LineChart></ResponsiveContainer></div></div>
  );
}

export function DriftBinsCard({ bins }: { bins: DriftBin[] }) {
  return (
    <div className="card min-h-0 flex-1 p-4"><div className="mb-1 text-[16px] font-bold">Distribution shift (quantiles of window A)</div><div className="h-[calc(100%-26px)]"><ResponsiveContainer width="100%" height="100%"><BarChart data={bins} margin={{ top: 4, right: 10, left: -16, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#E3EDF4" /><XAxis dataKey="bin" tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} unit="%" /><Tooltip /><Legend wrapperStyle={{ fontSize: 13 }} /><Bar dataKey="A" name="Window A" fill={C.blue} radius={[4, 4, 0, 0]} /><Bar dataKey="B" name="Window B" fill={C.amber} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></div>
  );
}

export function DriftSignalCard({ d }: { d: DriftResult }) {
  const rec = d.status === "Review recommended";
  return (
    <div className="card p-4"><H right={<Pill tone={rec ? "amber" : "outline"}>{d.status}</Pill>}>Drift signal</H><div className="mx-auto w-[78%]"><Gauge v={d.psi} /></div>
      <div className="-mt-1 grid grid-cols-2 gap-3 text-center"><div className="rounded-xl bg-mist py-2"><div className="text-[12px] font-bold uppercase tracking-wider text-slate">PSI</div><div className="text-[26px] font-bold leading-none">{d.psi.toFixed(2)}</div></div><div className="rounded-xl bg-mist py-2"><div className="text-[12px] font-bold uppercase tracking-wider text-slate">KS</div><div className="text-[26px] font-bold leading-none">{d.ks.toFixed(2)}</div></div></div><div className="mt-2 text-center text-[12.5px] text-slate">A reason to look, not a verdict.</div></div>
  );
}

export function LabelMaturityCard({ d, split, tip, onCompare }: { d: DriftResult; split: number; tip: boolean; onCompare: () => void }) {
  const pct = (s: number) => `${(s / d.maxStep) * 100}%`;
  return (
    <div className="card p-4"><H>Label maturity</H>
      <div className="relative h-7 overflow-hidden rounded-full bg-[repeating-linear-gradient(45deg,#F8D9A6,#F8D9A6_6px,#FBE8C6_6px,#FBE8C6_12px)]"><div className="h-full bg-teal" style={{ width: pct(d.cutoff) }} /><div className="absolute top-0 h-full w-[3px] bg-navy" style={{ left: pct(split) }} /></div>
      <div className="mt-1 flex justify-between text-[12px] text-slate"><span>step 0</span><span>teal: confirmed labels</span><span>744</span></div>
      <div className="mt-2 flex gap-2 text-[13px]"><Pill tone={d.labelsMaturedA ? "teal" : "amberOutline"}>A: {d.labelsMaturedA ? "matured" : "partly matured"}</Pill><Pill tone="amberOutline">B: not matured</Pill></div>
      <button onClick={onCompare} className="mt-3 w-full rounded-xl border border-[#CFE0EC] px-3 py-2 text-[14px] font-bold text-slate">Compare model performance</button>{tip && <div className="fade-up mt-1.5 rounded-lg bg-amber/25 px-3 py-1.5 text-[13px] font-bold">Not available: labels in window B have not matured. Data change only.</div>}</div>
  );
}

export function BenignCausesCard({ checks, onToggle }: { checks: Record<string, boolean>; onToggle: (cause: string) => void }) {
  return (
    <div className="card min-h-0 flex-1 p-4"><H>Possible benign causes</H>{CAUSES.map((c) => <label key={c} className="mb-2 flex cursor-pointer items-center gap-3 text-[14.5px]"><input type="checkbox" checked={!!checks[c]} onChange={() => onToggle(c)} className="h-5 w-5 accent-[#086694]" />{c}</label>)}</div>
  );
}
