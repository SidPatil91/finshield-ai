export function Delta({ label, before, after, goodWhenDown }: { label: string; before: number; after: number; goodWhenDown?: boolean }) {
  const d = after - before; const good = d === 0 ? null : goodWhenDown ? d < 0 : d > 0;
  return (<div className="rounded-xl bg-mist p-3 tabular-nums"><div className="text-[12.5px] font-bold uppercase tracking-wider text-slate">{label}</div><div className="mt-1 flex items-end gap-2"><span className="text-[30px] font-bold leading-none">{after}</span><span className="pb-0.5 text-[13px] text-slate">from {before}</span><span className={`ml-auto rounded-full px-2 py-0.5 text-[13px] font-bold ${good === null ? "bg-white text-slate" : good ? "bg-teal/15 text-teal" : "bg-amber/30 text-navy"}`}>{d > 0 ? "+" : ""}{d}</span></div></div>);
}
