import { useMemo } from "react";
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceArea, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { AlertRateDay, DriftBin, LabelDelayRow } from "../types";
import type { DriftRecord } from "../hooks/useDrift";
import { featureLabel } from "../hooks/useDrift";
import { C } from "./ui";

export const REVIEW = "#C8472F";
const GRID = "#DCE8F1";

interface TipItem { name?: string; value?: number | string; color?: string; payload?: Record<string, unknown> }
interface TipProps { active?: boolean; payload?: ReadonlyArray<TipItem>; label?: string | number }

function fmt(n: number, digits = 2) {
  return n.toLocaleString("en-IN", { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

export function ChartCard({
  title, subtitle, summary, children, table,
}: {
  title: string; subtitle: string; summary: string;
  children: React.ReactNode;
  table: { caption: string; head: string[]; rows: (string | number)[][] };
}) {
  return (
    <section className="card p-4">
      <div className="mb-1 flex flex-wrap items-baseline gap-x-2">
        <h3 className="text-[17px] font-bold text-navy">{title}</h3>
        <span className="text-[13px] text-slate">{subtitle}</span>
      </div>
      <div className="h-[260px]" role="img" aria-label={`${title}. ${summary}`}>{children}</div>
      <p className="mt-2 text-[13.5px] leading-snug text-slate">{summary}</p>
      <table className="sr-only">
        <caption>{table.caption}</caption>
        <thead><tr>{table.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>
          {table.rows.map((r, i) => (
            <tr key={i}>{r.map((cell, j) => <td key={j}>{cell}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function swatch(color?: string) {
  return color?.startsWith("url(") ? "repeating-linear-gradient(45deg, #F2A33A 0 2px, #fff 2px 4px)" : color;
}

function HistTip({ active, payload, label }: TipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-[#CFE0EC] bg-white px-3 py-2 text-[13px] shadow-md">
      <div className="mb-1 font-bold text-navy">Bin {String(label)}</div>
      {payload.map((p) => (
        <div key={String(p.name)} className="flex items-center gap-2 tabular-nums text-navy">
          <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: swatch(p.color) }} />
          <span>{p.name}:</span>
          <span className="font-bold">{fmt(typeof p.value === "number" ? p.value : 0, 1)}% of rows</span>
        </div>
      ))}
    </div>
  );
}

export function HistogramChart({
  record, maxStep, cutoff,
}: { record: DriftRecord; maxStep: number; cutoff: number }) {
  const data = useMemo<DriftBin[]>(() => record.bins, [record.bins]);
  const summary = useMemo(() => {
    if (record.matchingVariable) return record.note ?? "Matching variable; no residual shift measured.";
    const leader = record.bins.reduce(
      (best, b) => (Math.abs(b.B - b.A) > Math.abs(best.B - best.A) ? b : best),
      record.bins[0] ?? { bin: "n/a", A: 0, B: 0 },
    );
    const statusText = record.status === "Review recommended" ? "Review recommended" : "No action";
    return `${featureLabel(record.feature)} distribution, % of rows per quantile bin (units: % of rows). Window A steps ${record.windowA.start}–${record.windowA.end} (n=${record.windowA.n.toLocaleString("en-IN")}), window B steps ${record.windowB.start}–${record.windowB.end} (n=${record.windowB.n.toLocaleString("en-IN")}); labels matured up to step ${cutoff} of ${maxStep}. PSI ${fmt(record.psi)}, KS ${fmt(record.ks)}; largest gap in bin ${leader.bin} (A ${fmt(leader.A, 1)}% vs B ${fmt(leader.B, 1)}%). Status: ${statusText}.`;
  }, [record, cutoff, maxStep]);

  const subtitle = `% of rows per bin · A steps ${record.windowA.start}–${record.windowA.end} (n=${record.windowA.n.toLocaleString("en-IN")}) · B steps ${record.windowB.start}–${record.windowB.end} (n=${record.windowB.n.toLocaleString("en-IN")}) · labels matured ≤ step ${cutoff}`;

  if (record.matchingVariable) {
    return (
      <ChartCard
        title={`${featureLabel(record.feature)} distribution`}
        subtitle={subtitle}
        summary={summary}
        table={{ caption: "Seasonality-matched matching variable", head: ["Feature", "Status"], rows: [[featureLabel(record.feature), "No action"]] }}
      >
        <div className="flex h-full items-center justify-center rounded-xl bg-mist px-6 text-center text-[14px] text-slate">
          {featureLabel(record.feature)} is matched by construction in this view, so no histogram comparison is drawn.
        </div>
      </ChartCard>
    );
  }

  return (
    <ChartCard
      title={`${featureLabel(record.feature)} distribution shift`}
      subtitle={subtitle}
      summary={summary}
      table={{
        caption: `${featureLabel(record.feature)} distribution, % of rows per bin`,
        head: ["Bin", "Window A %", "Window B %"],
        rows: data.map((b) => [b.bin, fmt(b.A, 2), fmt(b.B, 2)]),
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
          <defs>
            <pattern id="drift-window-b" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
              <rect width="6" height="6" fill={C.amber} />
              <line x1="0" y1="0" x2="0" y2="6" stroke="#fff" strokeOpacity="0.65" strokeWidth="2" />
            </pattern>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
          <XAxis dataKey="bin" tick={{ fontSize: 12, fill: C.slate }} interval={0} tickFormatter={(v) => (String(v).length > 10 ? `${String(v).slice(0, 9)}…` : String(v))} />
          <YAxis tick={{ fontSize: 12, fill: C.slate }} unit="%" />
          <Tooltip content={(props) => <HistTip {...(props as TipProps)} />} />
          <Legend wrapperStyle={{ fontSize: 13 }} />
          <Bar dataKey="A" name="Window A (solid)" fill={C.blue} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="B" name="Window B (hatched)" fill="url(#drift-window-b)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function RateTip({ active, payload, label }: TipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as AlertRateDay | undefined;
  if (!row) return null;
  return (
    <div className="rounded-lg border border-[#CFE0EC] bg-white px-3 py-2 text-[13px] tabular-nums shadow-md text-navy">
      <div className="mb-1 font-bold">Day {row.dayIndex} · steps {row.stepStart}–{row.stepEnd}</div>
      <div>Alert rate: {fmt(row.alertRate * 100)}% ({row.alerts.toLocaleString("en-IN")} alerts of {row.rows.toLocaleString("en-IN")} rows)</div>
      <div>Fraud cases: {row.fraud.toLocaleString("en-IN")} · labels {row.labelsMatured ? "matured" : "not matured"}</div>
    </div>
  );
}

export function AlertRateChart({ days, cutoff, maxStep, splitStart }: { days: AlertRateDay[]; cutoff: number; maxStep: number; splitStart: number }) {
  const data = useMemo(
    () => days.map((d) => ({
      ...d,
      stepMid: Math.round((d.stepStart + d.stepEnd) / 2),
      ratePct: Math.round(d.alertRate * 100 * 100) / 100,
    })),
    [days],
  );
  const summary = useMemo(() => {
    if (data.length === 0) return "No daily alert-rate rows were exported.";
    const rates = data.map((d) => d.ratePct);
    const lo = data[rates.indexOf(Math.min(...rates))];
    const hi = data[rates.indexOf(Math.max(...rates))];
    const totalRows = data.reduce((s, d) => s + d.rows, 0);
    return `Alert rate per day (units: % of rows scored at or above threshold). Steps ${data[0].stepStart}–${data[data.length - 1].stepEnd}, ${data.length} days, ${totalRows.toLocaleString("en-IN")} rows; labels matured up to step ${cutoff} of ${maxStep}. Low ${fmt(lo.ratePct)}% on day ${lo.dayIndex} (steps ${lo.stepStart}–${lo.stepEnd}), high ${fmt(hi.ratePct)}% on day ${hi.dayIndex} (steps ${hi.stepStart}–${hi.stepEnd}).`;
  }, [data, cutoff, maxStep]);

  const first = data[0];
  const last = data[data.length - 1];

  return (
    <ChartCard
      title="Daily alert rate"
      subtitle={`% of rows · steps ${first?.stepStart ?? 0}–${last?.stepEnd ?? 0} · n=${data.reduce((s, d) => s + d.rows, 0).toLocaleString("en-IN")} rows · labels matured ≤ step ${cutoff}`}
      summary={summary}
      table={{
        caption: "Daily alert rate with case counts",
        head: ["Day", "Steps", "Rows", "Alerts", "Alert rate %", "Fraud cases", "Labels matured"],
        rows: days.map((d) => [d.dayIndex, `${d.stepStart}–${d.stepEnd}`, d.rows, d.alerts, fmt(d.alertRate * 100, 2), d.fraud, d.labelsMatured ? "yes" : "no"]),
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 12, right: 16, left: -4, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
          <XAxis dataKey="stepMid" type="number" domain={["dataMin", "dataMax"]} tick={{ fontSize: 12, fill: C.slate }} name="step" />
          <YAxis tick={{ fontSize: 12, fill: C.slate }} unit="%" />
          <Tooltip content={(props) => <RateTip {...(props as TipProps)} />} />
          {cutoff > splitStart && <ReferenceArea x1={splitStart} x2={cutoff} fill={C.blue} fillOpacity={0.06} />}
          {cutoff < maxStep && <ReferenceArea x1={Math.max(cutoff, splitStart)} x2={maxStep} fill={C.amber} fillOpacity={0.08} />}
          <ReferenceLine x={cutoff} stroke={C.navy} strokeDasharray="5 4" label={{ value: `labels matured ≤ ${cutoff}`, fontSize: 12, fill: C.navy, position: "insideTopLeft" }} />
          <Line type="linear" dataKey="ratePct" name="Alert rate %" stroke={C.teal} strokeWidth={3} dot={{ r: 3.5, fill: C.teal }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function DelayTip({ active, payload, label }: TipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as (LabelDelayRow & { label: string }) | undefined;
  if (!row) return null;
  return (
    <div className="rounded-lg border border-[#CFE0EC] bg-white px-3 py-2 text-[13px] tabular-nums shadow-md text-navy">
      <div className="mb-1 font-bold">Steps {row.windowStart}–{row.windowEnd}</div>
      <div>Precision: {fmt(row.precision * 100, 1)}% ({row.alerts} alerts)</div>
      <div>Recall: {fmt(row.recall * 100, 1)}% ({row.fraud} fraud cases)</div>
      <div>PR-AUC: {fmt(row.prAuc * 100, 1)}% · {row.rows.toLocaleString("en-IN")} rows</div>
      <div>Labels: {row.labelsMatured ? "matured" : "not matured"}</div>
    </div>
  );
}

export function LabelDelayChart({
  rows, delay, cutoff, maxStep,
}: { rows: LabelDelayRow[]; delay: number; cutoff: number; maxStep: number }) {
  const data = useMemo(
    () => rows.map((r) => ({
      ...r,
      label: `${r.windowStart}–${r.windowEnd}`,
      precisionPct: Math.round(r.precision * 1000) / 10,
      recallPct: Math.round(r.recall * 1000) / 10,
      prAucPct: Math.round(r.prAuc * 1000) / 10,
    })),
    [rows],
  );
  const summary = useMemo(() => {
    if (data.length === 0) return "No matured-label performance rows are available for this delay.";
    const p = data.map((r) => r.precisionPct);
    const rc = data.map((r) => r.recallPct);
    return `Matured-label performance at ${delay}-step label delay (cutoff step ${cutoff} of ${maxStep}); ${data.length} window${data.length === 1 ? "" : "s"}, units: %. Precision ${fmt(Math.min(...p), 1)}–${fmt(Math.max(...p), 1)}%, recall ${fmt(Math.min(...rc), 1)}–${fmt(Math.max(...rc), 1)}%. Only windows with matured labels are included.`;
  }, [data, delay, cutoff, maxStep]);

  return (
    <ChartCard
      title="Performance on matured labels"
      subtitle={`units: % · delay ${delay} steps · cutoff step ${cutoff} · ${data.length} matured window${data.length === 1 ? "" : "s"}`}
      summary={summary}
      table={{
        caption: `Matured-label performance at ${delay}-step delay`,
        head: ["Window steps", "Rows", "Alerts", "Fraud cases", "Precision %", "Recall %", "PR-AUC %", "Labels matured"],
        rows: data.map((r) => [`${r.windowStart}–${r.windowEnd}`, r.rows, r.alerts, r.fraud, fmt(r.precisionPct, 1), fmt(r.recallPct, 1), fmt(r.prAucPct, 1), r.labelsMatured ? "yes" : "no"]),
      }}
    >
      {data.length === 0 ? (
        <div className="flex h-full items-center justify-center rounded-xl bg-mist px-6 text-center text-[14px] text-slate">
          No window has matured labels at this delay. Lower the label delay to include more windows.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 12, right: 16, left: -4, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
            <XAxis dataKey="label" tick={{ fontSize: 12, fill: C.slate }} name="window steps" />
            <YAxis tick={{ fontSize: 12, fill: C.slate }} unit="%" domain={[0, 100]} />
            <Tooltip content={(props) => <DelayTip {...(props as TipProps)} />} />
            <Legend wrapperStyle={{ fontSize: 13 }} />
            <Line type="monotone" dataKey="precisionPct" name="Precision (solid, hollow markers)" stroke={C.teal} strokeWidth={3} dot={{ r: 4.5, fill: "#fff", stroke: C.teal, strokeWidth: 2 }} isAnimationActive={false} />
            <Line type="monotone" dataKey="recallPct" name="Recall (dashed, small dots)" stroke={C.blue} strokeWidth={2.5} strokeDasharray="6 4" dot={{ r: 3, fill: C.blue }} isAnimationActive={false} />
            <Line type="monotone" dataKey="prAucPct" name="PR-AUC (dotted, hollow markers)" stroke={C.navy} strokeWidth={2.5} strokeDasharray="2 3" dot={{ r: 4, fill: "#fff", stroke: C.navy, strokeWidth: 2 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}
