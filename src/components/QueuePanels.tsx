import { Bar, BarChart, Cell, ResponsiveContainer, XAxis, YAxis } from "recharts";
import type { LiveRow } from "../hooks/useQueue";
import { C, H, money, Pill } from "./ui";

export function LiveScoring({ live, threshold }: { live: LiveRow[]; threshold: number }) {
  return (
    <div className="card min-h-0 flex-1 overflow-hidden p-4"><H n={1} right={<Pill tone="soft">simulated</Pill>}>Live scoring</H>
      <div className="space-y-1.5">{live.map((t) => (<div key={t.id} className={`fade-up flex items-center gap-2 rounded-xl px-3 py-2 text-[13.5px] ${t.score >= threshold ? "bg-amber/20" : "bg-mist/70"}`}>{t.score >= threshold ? <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber opacity-75" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber" /></span> : <span className="h-2.5 w-2.5 rounded-full bg-blue/50" />}<b className="w-[68px]">{t.id}</b><span className="flex-1 text-slate">{t.type === "TRANSFER" ? "Transfer" : "Cash-out"} {money(t.amount)}</span><b>{t.score.toFixed(2)}</b></div>))}</div></div>
  );
}

export function ScoreDistribution({ bins, threshold }: { bins: { b: string; n: number; hot: boolean }[]; threshold: number }) {
  return (
    <div className="card p-4"><H>Score distribution</H><div className="h-[150px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={bins} margin={{ top: 4, right: 4, left: -22, bottom: 0 }}><XAxis dataKey="b" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} allowDecimals={false} /><Bar dataKey="n" radius={[4, 4, 0, 0]}>{bins.map((b, i) => <Cell key={i} fill={b.hot ? C.amber : "#B9D0E0"} />)}</Bar></BarChart></ResponsiveContainer></div><div className="text-[12.5px] text-slate">Amber bars are at or above the current threshold ({threshold.toFixed(2)}).</div></div>
  );
}
