import { Area, AreaChart, ResponsiveContainer } from "recharts";
import { useCount } from "../hooks/useData";

export function Kpi({ label, value, data, color, sub }: { label: string; value: number; data: { v: number }[]; color: string; sub: string }) {
  const n = useCount(value);
  return (<div className="card relative overflow-hidden p-4"><div className="text-[13px] font-bold uppercase tracking-wider text-slate">{label}</div><div className="mt-1 text-[34px] font-bold leading-none">{n}</div><div className="mt-1 text-[13px] text-slate">{sub}</div>
    <div className="absolute right-2 top-3 h-12 w-[38%]"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data}><defs><linearGradient id={"g" + label.replace(/ /g, "")} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={0.45} /><stop offset="100%" stopColor={color} stopOpacity={0} /></linearGradient></defs><Area type="monotone" dataKey="v" stroke={color} strokeWidth={2} fill={`url(#g${label.replace(/ /g, "")})`} isAnimationActive={false} /></AreaChart></ResponsiveContainer></div></div>);
}
