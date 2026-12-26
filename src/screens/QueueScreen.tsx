import { Kpi } from "../components/Kpi";
import { LiveScoring, ScoreDistribution } from "../components/QueuePanels";
import { QueueTable } from "../components/QueueTable";
import { C } from "../components/ui";
import { useQueue } from "../hooks/useQueue";

export default function QueueScreen({ tick, open, q }: { tick: number; open: (id: string) => void; q: string }) {
  const { al, lg, th, sc, bandF, setBandF, live } = useQueue(tick);
  if (!al || !lg || th === null || !sc) return null;
  const list = al.filter((a) => (bandF === "All" || a.band === bandF) && a.id.toLowerCase().includes(q.toLowerCase()));
  const spark = (k: number) => Array.from({ length: 10 }, (_, i) => ({ v: 4 + ((i * 7 + k * 5) % 9) + i * (k === 2 ? 0.8 : 0.3) }));
  const bins = Array.from({ length: 10 }, (_, i) => { const lo = 0.5 + i * 0.05; return { b: lo.toFixed(2), n: sc.filter((x) => x >= lo && x < lo + 0.05).length, hot: lo + 0.0001 >= th }; });
  return (
    <div className="grid h-full grid-cols-[1fr_350px] gap-5">
      <div className="flex min-h-0 flex-col gap-4">
        <div className="grid grid-cols-4 gap-4"><Kpi label="In queue" value={al.length} data={spark(1)} color={C.teal} sub="above threshold" /><Kpi label="Awaiting review" value={al.filter((a) => a.status === "New").length} data={spark(2)} color={C.amber} sub="needs a person" /><Kpi label="Reviewed" value={lg.total} data={spark(3)} color={C.blue} sub="in the audit ledger" /><div className="card p-4"><div className="text-[13px] font-bold uppercase tracking-wider text-slate">Threshold</div><div className="mt-1 text-[34px] font-bold leading-none">{th.toFixed(2)}</div><div className="mt-1 text-[13px] text-slate">changed only via Trust Gate</div></div></div>
        <QueueTable list={list} bandF={bandF} onBandFChange={setBandF} onOpen={open} />
      </div>
      <div className="flex min-h-0 flex-col gap-4">
        <LiveScoring live={live} threshold={th} />
        <ScoreDistribution bins={bins} threshold={th} />
      </div>
    </div>
  );
}
