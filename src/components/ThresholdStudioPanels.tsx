import { useMemo } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { EvaluatedCurvePoint, ThresholdStudioData } from "../hooks/useThresholdStudio";
import { C, H, Pill } from "./ui";

const fmtInt = (n: number) => Math.round(n).toLocaleString("en-IN");

export function StudioInputsCard({
  capacity,
  onCapacityChange,
  costRatio,
  onCostRatioChange,
  defaultCapacity,
}: {
  capacity: number;
  onCapacityChange: (value: number) => void;
  costRatio: number;
  onCostRatioChange: (value: number) => void;
  defaultCapacity: number;
}) {
  return (
    <div className="card p-4">
      <H n={1} right={<Pill tone="amberOutline">User assumptions</Pill>}>
        Operating constraints &amp; cost ratio
      </H>
      <p className="mb-3 text-[13.5px] leading-snug text-slate">
        Analyst capacity and miss-vs-false-alert cost ratio are{" "}
        <strong className="text-navy">user assumptions</strong>, not learned from PaySim. Adjust
        them to test how operational trade-offs shift the recommended threshold.
      </p>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-[#CFE0EC] bg-mist/40 p-3">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="studio-capacity" className="text-[14px] font-bold text-navy">
              Analyst capacity (alerts / day)
            </label>
            <span className="tabular-nums text-[18px] font-bold text-teal">{capacity}</span>
          </div>
          <input
            id="studio-capacity"
            type="range"
            min={5}
            max={250}
            step={5}
            value={capacity}
            onChange={(e) => onCapacityChange(Number(e.target.value))}
            className="mt-2 w-full accent-[#086694]"
          />
          <div className="mt-1 flex items-center justify-between text-[12px] text-slate tabular-nums">
            <span>5 / day</span>
            <button
              type="button"
              onClick={() => onCapacityChange(defaultCapacity)}
              className="font-bold text-teal underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal"
            >
              Reset to policy ({defaultCapacity}/day)
            </button>
            <span>250 / day</span>
          </div>
        </div>

        <div className="rounded-xl border border-[#CFE0EC] bg-mist/40 p-3">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="studio-cost-ratio" className="text-[14px] font-bold text-navy">
              Cost ratio (missed fraud : false alert)
            </label>
            <span className="tabular-nums text-[18px] font-bold text-[#8A5200]">{costRatio}:1</span>
          </div>
          <input
            id="studio-cost-ratio"
            type="range"
            min={1}
            max={50}
            step={1}
            value={costRatio}
            onChange={(e) => onCostRatioChange(Number(e.target.value))}
            className="mt-2 w-full accent-[#F2A33A]"
          />
          <div className="mt-1 flex items-center justify-between text-[12px] text-slate tabular-nums">
            <span>1:1 (equal)</span>
            <span>User assumption</span>
            <span>50:1 (miss-heavy)</span>
          </div>
        </div>
      </div>
    </div>
  );
}

interface PRTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: EvaluatedCurvePoint }>;
}

function PRTooltip({ active, payload }: PRTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-xl border border-[#CFE0EC] bg-white px-3 py-2 text-[12.5px] text-navy shadow-md tabular-nums">
      <div className="font-bold">Threshold {p.threshold.toFixed(2)}</div>
      <div>Precision: {(p.precision * 100).toFixed(1)}%</div>
      <div>Recall: {(p.recall * 100).toFixed(1)}%</div>
      <div>Expected alerts / day: {p.alertsPerDay.toFixed(1)}</div>
      <div>Expected cost / day: {p.costPerDay.toFixed(1)} units</div>
    </div>
  );
}

export function PRCurveCard({ data }: { data: ThresholdStudioData }) {
  const chartData = useMemo(
    () => [...data.points].sort((a, b) => a.recall - b.recall),
    [data.points],
  );

  const rec = data.recommended;
  const stepsLabel = data.testSteps
    ? `test steps ${data.testSteps[0]}–${data.testSteps[1]}`
    : "held-out test split";

  return (
    <div className="card flex min-h-0 flex-col p-4">
      <H n={2} right={<Pill tone="soft">metrics.json · {data.modelName}</Pill>}>
        Precision-Recall curve
      </H>
      <p className="mb-2 text-[13px] text-slate">
        Evaluated on {stepsLabel} ({fmtInt(data.testRows)} rows, {fmtInt(data.testFraud)} fraud
        cases over {data.testDays.toFixed(1)} days). Amber marker shows the recommended threshold.
      </p>

      <div
        className="h-[260px] w-full"
        role="img"
        aria-label={
          rec
            ? `Precision-Recall curve for ${data.modelName}. Recommended threshold ${rec.threshold.toFixed(2)} achieves ${(rec.precision * 100).toFixed(1)}% precision and ${(rec.recall * 100).toFixed(1)}% recall at ${rec.alertsPerDay.toFixed(1)} alerts per day.`
            : `Precision-Recall curve for ${data.modelName}.`
        }
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 10, right: 16, left: -10, bottom: 16 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E3EDF4" />
            <XAxis
              dataKey="recall"
              type="number"
              domain={[0, 1]}
              tickFormatter={(v: number) => `${Math.round(v * 100)}%`}
              tick={{ fontSize: 12 }}
              label={{ value: "Recall (% of fraud caught)", position: "insideBottom", offset: -10, fontSize: 12 }}
            />
            <YAxis
              dataKey="precision"
              type="number"
              domain={[0, 1]}
              tickFormatter={(v: number) => `${Math.round(v * 100)}%`}
              tick={{ fontSize: 12 }}
            />
            <Tooltip content={<PRTooltip />} />
            <Line
              type="monotone"
              dataKey="precision"
              name="Precision"
              stroke={C.teal}
              strokeWidth={2.5}
              dot={false}
              isAnimationActive={false}
            />
            {rec && (
              <ReferenceDot
                x={rec.recall}
                y={rec.precision}
                r={6}
                fill={C.amber}
                stroke={C.navy}
                strokeWidth={2}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <table className="sr-only">
        <caption>Precision-Recall curve points from metrics.json</caption>
        <thead>
          <tr>
            <th>Threshold</th>
            <th>Precision</th>
            <th>Recall</th>
            <th>Alerts per day</th>
          </tr>
        </thead>
        <tbody>
          {data.points.map((p) => (
            <tr key={p.threshold}>
              <td>{p.threshold.toFixed(2)}</td>
              <td>{(p.precision * 100).toFixed(1)}%</td>
              <td>{(p.recall * 100).toFixed(1)}%</td>
              <td>{p.alertsPerDay.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RecommendationCard({
  data,
  capacity,
  costRatio,
  onSendToGate,
}: {
  data: ThresholdStudioData;
  capacity: number;
  costRatio: number;
  onSendToGate: (threshold: number) => void;
}) {
  const rec = data.recommended;
  const unc = data.unconstrainedMinCost;
  if (!rec) return null;

  const differsFromUnconstrained =
    unc !== null && Math.abs(unc.threshold - rec.threshold) > 1e-6;

  return (
    <div className="card flex flex-col gap-3 p-4">
      <H n={3} right={<Pill tone="navy">Human approval required</Pill>}>
        Recommended threshold
      </H>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl bg-mist p-3">
          <div className="text-[12px] font-bold uppercase tracking-wider text-slate">
            Recommended
          </div>
          <div className="mt-1 tabular-nums text-[28px] font-bold leading-none text-navy">
            {rec.threshold.toFixed(2)}
          </div>
          <div className="mt-1 tabular-nums text-[12px] text-slate">
            Current: {data.currentThreshold.toFixed(2)}
          </div>
        </div>

        <div className="rounded-xl bg-mist p-3">
          <div className="text-[12px] font-bold uppercase tracking-wider text-slate">
            Expected alerts / day
          </div>
          <div className="mt-1 tabular-nums text-[28px] font-bold leading-none text-teal">
            {rec.alertsPerDay.toFixed(1)}
          </div>
          <div className="mt-1 tabular-nums text-[12px] text-slate">
            Cap: {capacity} / day
          </div>
        </div>

        <div className="rounded-xl bg-mist p-3">
          <div className="text-[12px] font-bold uppercase tracking-wider text-slate">
            Precision / Recall
          </div>
          <div className="mt-1 tabular-nums text-[22px] font-bold leading-none text-navy">
            {(rec.precision * 100).toFixed(1)}% / {(rec.recall * 100).toFixed(1)}%
          </div>
          <div className="mt-1 tabular-nums text-[12px] text-slate">
            {fmtInt(rec.tp)} caught · {fmtInt(rec.fp)} false
          </div>
        </div>

        <div className="rounded-xl bg-mist p-3">
          <div className="text-[12px] font-bold uppercase tracking-wider text-slate">
            Min expected cost / day
          </div>
          <div className="mt-1 tabular-nums text-[28px] font-bold leading-none text-[#8A5200]">
            {rec.costPerDay.toFixed(1)}
          </div>
          <div className="mt-1 tabular-nums text-[12px] text-slate">
            At {costRatio}:1 ratio
          </div>
        </div>
      </div>

      {!data.capacityMet && (
        <div className="rounded-xl border border-amber bg-amber/15 px-3 py-2 text-[13px] text-navy">
          No curve point fits within {capacity} alerts/day; showing the lowest-volume threshold (
          {rec.alertsPerDay.toFixed(1)} alerts/day).
        </div>
      )}

      {data.capacityMet && differsFromUnconstrained && unc && (
        <div className="rounded-xl bg-ice px-3 py-2 text-[13px] text-navy">
          Unconstrained minimum cost occurs at threshold{" "}
          <strong className="tabular-nums">{unc.threshold.toFixed(2)}</strong> (
          <span className="tabular-nums">{unc.alertsPerDay.toFixed(1)}</span> alerts/day), which
          exceeds the {capacity}/day analyst capacity.
        </div>
      )}

      <div className="rounded-xl bg-ice px-3 py-2.5 text-[13px] leading-snug text-navy">
        <strong>Who decides the threshold, and how:</strong> Threshold Studio computes the
        minimum-cost operating point from{" "}
        <code className="rounded bg-white px-1">metrics.json</code> PR-curve points and your
        assumed capacity and cost ratio. It does <em>not</em> change production scoring—a
        Model-risk reviewer must replay and approve the proposal in <strong>Trust Gate</strong>.
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => onSendToGate(rec.threshold)}
          className="rounded-xl bg-navy px-6 py-2.5 text-[15px] font-bold text-white transition hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
        >
          Send to Trust Gate
        </button>
        <span className="text-[12.5px] text-slate">
          Passes {rec.threshold.toFixed(2)} as a proposal to Trust Gate without applying it.
        </span>
      </div>
    </div>
  );
}
