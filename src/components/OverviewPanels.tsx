import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { OverviewData } from "../hooks/useOverview";
import { C, H, Pill } from "./ui";

const fmt = (n: number, digits = 0) =>
  n.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function OverviewKpis({ d }: { d: OverviewData }) {
  const primary = d.models.find((m) => m.name === d.primaryModel);
  const m = primary?.m;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      <div className="card p-4">
        <div className="text-[12.5px] font-bold uppercase tracking-wider text-slate">Alerts in queue</div>
        <div className="mt-1 text-[32px] font-bold leading-none tabular-nums">{fmt(d.alerts.length)}</div>
        <div className="mt-1 text-[13px] text-slate">score ≥ {d.threshold.toFixed(2)} · alerts.json</div>
      </div>
      <div className="card p-4">
        <div className="text-[12.5px] font-bold uppercase tracking-wider text-slate">Awaiting review</div>
        <div className="mt-1 text-[32px] font-bold leading-none tabular-nums">{fmt(d.awaiting)}</div>
        <div className="mt-1 text-[13px] text-slate">New status · {d.highBand} in High band</div>
      </div>
      <div className="card p-4">
        <div className="text-[12.5px] font-bold uppercase tracking-wider text-slate">Reviewed in ledger</div>
        <div className="mt-1 text-[32px] font-bold leading-none tabular-nums">{fmt(d.ledger.total)}</div>
        <div className="mt-1 text-[13px] text-slate">{fmt(d.reviewedAlerts)} of {fmt(d.alerts.length)} queue rows resolved here</div>
      </div>
      <div className="card p-4">
        <div className="text-[12.5px] font-bold uppercase tracking-wider text-slate">Current threshold</div>
        <div className="mt-1 text-[32px] font-bold leading-none tabular-nums">{d.threshold.toFixed(2)}</div>
        <div className="mt-1 text-[13px] text-slate">changes only via Trust Gate</div>
      </div>
      <div className="card p-4">
        <div className="text-[12.5px] font-bold uppercase tracking-wider text-slate">Primary model PR-AUC</div>
        <div className="mt-1 text-[32px] font-bold leading-none tabular-nums">{m?.pr_auc !== undefined ? m.pr_auc.toFixed(3) : "n/a"}</div>
        <div className="mt-1 truncate text-[13px] text-slate">{d.primaryModel || "no model"} · test split</div>
      </div>
    </div>
  );
}

export function ActivityCard({ d }: { d: OverviewData }) {
  return (
    <div className="card flex min-h-0 flex-1 flex-col p-4">
      <H n={1} right={<span className="text-[12.5px] font-normal text-slate">24-step days · alerts.json</span>}>Activity over time</H>
      <div className="min-h-[150px] flex-1">
        {d.activity.length === 0 ? (
          <div className="flex h-full items-center justify-center text-[14px] text-slate">No alerts to chart yet.</div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={d.activity} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
              <defs>
                <pattern id="ov-reviewed" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
                  <rect width="6" height="6" fill={C.blue} />
                  <line x1="0" y1="0" x2="0" y2="6" stroke="#fff" strokeOpacity="0.65" strokeWidth="2" />
                </pattern>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E3EDF4" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
              <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
              <Tooltip
                labelFormatter={(_, payload) => {
                  const p = payload?.[0]?.payload as { label?: string; stepStart?: number; stepEnd?: number } | undefined;
                  return p?.label ? `${p.label} (steps ${p.stepStart}–${p.stepEnd})` : "";
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12.5 }} />
              <Bar dataKey="fresh" name="New (solid)" stackId="a" fill={C.teal} radius={[0, 0, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="reviewed" name="Reviewed (hatched)" stackId="a" fill="url(#ov-reviewed)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
      <div className="mt-1 text-[12.5px] text-slate">
        Counted from {fmt(d.alerts.length)} alert rows in alerts.json. “Reviewed” is this browser session’s ledger state.
      </div>
    </div>
  );
}

export function RiskDistributionCard({ d }: { d: OverviewData }) {
  return (
    <div className="card flex min-h-0 flex-1 flex-col p-4">
      <H n={2} right={<span className="text-[12.5px] font-normal text-slate">0.05 score bins</span>}>Risk distribution</H>
      <div className="min-h-[150px] flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={d.riskBins} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
            <defs>
              <pattern id="ov-at-threshold" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
                <rect width="6" height="6" fill={C.amber} />
                <line x1="0" y1="0" x2="0" y2="6" stroke="#fff" strokeOpacity="0.65" strokeWidth="2" />
              </pattern>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#E3EDF4" />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
            <Tooltip formatter={(value) => [fmt(Number(value)), "Alerts"]} labelFormatter={(l) => `Score ${l}`} />
            <ReferenceLine x={d.riskBins.reduce((best, b) => (Math.abs(b.lo - d.threshold) < Math.abs(best.lo - d.threshold) ? b : best), d.riskBins[0]).label} stroke={C.navy} strokeDasharray="4 3" />
            <Bar dataKey="count" name="Alerts" radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {d.riskBins.map((b) => <Cell key={b.label} fill={b.atOrAbove ? "url(#ov-at-threshold)" : "#B9D0E0"} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-slate">
        <span>Amber hatched bins sit at or above threshold {d.threshold.toFixed(2)}.</span>
        {d.bandCounts.map((b) => (
          <span key={b.band} className="tabular-nums">
            <b className="text-navy">{b.band}:</b> {fmt(b.count)}
          </span>
        ))}
        {d.belowRange > 0 && <span>{fmt(d.belowRange)} rows score below 0.50 and are not binned.</span>}
      </div>
    </div>
  );
}

export function DriftSummaryCard({ d }: { d: OverviewData }) {
  const dr = d.drift;
  return (
    <div className="card flex min-h-0 flex-col p-4">
      <H n={3} right={<Pill tone="soft">statistics, not proof</Pill>}>Drift summary</H>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-mist px-2 py-2">
          <div className="text-[11.5px] font-bold uppercase tracking-wider text-slate">Pairs</div>
          <div className="text-[22px] font-bold leading-tight tabular-nums">{fmt(dr.pairs)}</div>
        </div>
        <div className="rounded-xl bg-amber/20 px-2 py-2">
          <div className="text-[11.5px] font-bold uppercase tracking-wider text-slate">Review advised</div>
          <div className="text-[22px] font-bold leading-tight tabular-nums">{fmt(dr.review)}</div>
        </div>
        <div className="rounded-xl bg-mist px-2 py-2">
          <div className="text-[11.5px] font-bold uppercase tracking-wider text-slate">No action</div>
          <div className="text-[22px] font-bold leading-tight tabular-nums">{fmt(dr.noAction)}</div>
        </div>
      </div>
      {dr.worst && (
        <div className="mt-3 rounded-xl border border-[#E3EDF4] px-3 py-2 text-[13.5px]">
          <div className="flex items-center gap-2">
            <span className="text-slate">Highest PSI</span>
            <b className="tabular-nums">{dr.worst.feature}</b>
            <b className="tabular-nums text-navy">{dr.worst.psi.toFixed(2)}</b>
            <Pill tone={dr.worst.status === "Review recommended" ? "amber" : "outline"}>{dr.worst.status}</Pill>
          </div>
          <div className="mt-0.5 text-[12.5px] text-slate">{dr.worst.scope} · pairwise window comparison from drift.json</div>
        </div>
      )}
      <div className="mt-3 min-h-[92px] flex-1">
        {dr.trend.length === 0 ? (
          <div className="text-[13.5px] text-slate">No alert-rate days in drift.json.</div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={dr.trend} margin={{ top: 6, right: 12, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E3EDF4" />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} unit="%" />
              <Tooltip formatter={(value) => [`${Number(value).toFixed(2)}%`, "Alert rate"]} labelFormatter={(day) => `Day ${day}`} />
              <Line type="monotone" dataKey="rate" name="Alert rate" stroke={C.teal} strokeWidth={2.5} dot={{ r: 2.5, fill: C.teal }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
      <div className="mt-1 text-[12.5px] leading-snug text-slate">
        Alert rate per day from drift.json; {dr.maturedDays} of {dr.days} days have matured labels.
        {dr.latestRate !== null ? ` Latest day ${dr.latestDay}: ${dr.latestRate.toFixed(2)}%.` : ""}
        {dr.syntheticPairs > 0 ? ` ${dr.syntheticPairs} synthetic pair${dr.syntheticPairs === 1 ? "" : "s"} included.` : ""}
      </div>
    </div>
  );
}

export function ModelMetricsCard({ d }: { d: OverviewData }) {
  const primary = d.models.find((m) => m.name === d.primaryModel);
  const m = primary?.m;
  const cells: { label: string; value: string }[] = [
    { label: "Precision", value: m?.precision !== undefined ? m.precision.toFixed(3) : "n/a" },
    { label: "Recall", value: m?.recall !== undefined ? m.recall.toFixed(3) : "n/a" },
    { label: "F1", value: m?.f1 !== undefined ? m.f1.toFixed(3) : "n/a" },
    { label: "Precision@K", value: m?.precision_at_k !== undefined ? m.precision_at_k.toFixed(3) : "n/a" },
    { label: "Alerts / day", value: m?.alerts_per_day !== undefined ? m.alerts_per_day.toFixed(1) : "n/a" },
    { label: "PR-AUC", value: m?.pr_auc !== undefined ? m.pr_auc.toFixed(3) : "n/a" },
  ];
  return (
    <div className="card flex min-h-0 flex-col p-4">
      <H n={4} right={<span className="text-[12.5px] font-normal text-slate">metrics.json</span>}>Model test metrics</H>
      <div className="text-[14px] font-bold">{primary?.name ?? "No model found"}</div>
      <div className="mb-2 text-[12.5px] leading-snug text-slate">{primary?.description ?? "metrics.json contains no model reports."}</div>
      <div className="grid grid-cols-3 gap-2">
        {cells.map((c) => (
          <div key={c.label} className="rounded-xl bg-mist px-2.5 py-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate">{c.label}</div>
            <div className="text-[18px] font-bold leading-tight tabular-nums">{c.value}</div>
          </div>
        ))}
      </div>
      <div className="mt-2.5 text-[12.5px] leading-snug text-slate">
        Test split: {fmt(d.dataset.testRows)} rows, {fmt(d.dataset.testFraud)} fraud. Kept dataset: {fmt(d.dataset.keptRows)} rows,
        fraud rate {(d.dataset.fraudRate * 100).toFixed(3)}%. Metrics are read from metrics.json at the chosen threshold.
      </div>
    </div>
  );
}
