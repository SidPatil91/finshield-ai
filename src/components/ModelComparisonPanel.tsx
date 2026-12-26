import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ModelComparisonData, ModelComparisonRow } from "../hooks/useModelComparison";
import { C, H, Pill } from "./ui";

const f3 = (n: number | undefined) => (n === undefined ? "n/a" : n.toFixed(3));
const ciText = (ci: [number, number] | undefined) =>
  ci ? `[${ci[0].toFixed(3)}–${ci[1].toFixed(3)}]` : "n/a";
const fmtInt = (n: number) => n.toLocaleString("en-IN");

function ModelRowCard({ row }: { row: ModelComparisonRow }) {
  const m = row.metric;
  const ci = m.bootstrap_ci_95;
  const cm = m.confusion_matrix;
  return (
    <div className="rounded-xl border border-[#CFE0EC] bg-white p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-bold text-navy" title={row.name}>{row.name}</div>
          <div className="text-[11.5px] leading-snug text-slate">{row.description}</div>
        </div>
        {row.usesBalanceColumns && <Pill tone="amberOutline">leakage</Pill>}
      </div>

      <table className="mt-2 w-full border-collapse text-left text-[12px]">
        <caption className="sr-only">{row.name} held-out test metrics with 95% intervals</caption>
        <thead>
          <tr className="text-[10.5px] uppercase tracking-wider text-slate">
            <th scope="col" className="py-1 font-bold">Metric</th>
            <th scope="col" className="py-1 text-right font-bold">Test</th>
            <th scope="col" className="py-1 text-right font-bold">95% CI</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          <tr className="border-t border-[#E3EDF4]">
            <th scope="row" className="py-1 font-normal text-slate">Precision</th>
            <td className="py-1 text-right font-bold">{f3(m.precision)}</td>
            <td className="py-1 text-right text-slate">{ciText(ci?.precision_ci95)}</td>
          </tr>
          <tr className="border-t border-[#E3EDF4]">
            <th scope="row" className="py-1 font-normal text-slate">Recall</th>
            <td className="py-1 text-right font-bold">{f3(m.recall)}</td>
            <td className="py-1 text-right text-slate">{ciText(ci?.recall_ci95)}</td>
          </tr>
          <tr className="border-t border-[#E3EDF4]">
            <th scope="row" className="py-1 font-normal text-slate">F1</th>
            <td className="py-1 text-right font-bold">{f3(m.f1)}</td>
            <td className="py-1 text-right text-slate">—</td>
          </tr>
          <tr className="border-t border-[#E3EDF4]">
            <th scope="row" className="py-1 font-normal text-slate">PR-AUC</th>
            <td className="py-1 text-right font-bold">{f3(m.pr_auc)}</td>
            <td className="py-1 text-right text-slate">—</td>
          </tr>
          <tr className="border-t border-[#E3EDF4]">
            <th scope="row" className="py-1 font-normal text-slate">Precision@K</th>
            <td className="py-1 text-right font-bold">{f3(m.precision_at_k)}</td>
            <td className="py-1 text-right text-slate">—</td>
          </tr>
        </tbody>
      </table>

      {cm && (
        <table className="mt-2.5 w-full border-collapse text-center text-[11.5px]">
          <caption className="pb-1 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate">
            Confusion matrix · held-out test
          </caption>
          <thead>
            <tr>
              <th scope="col" className="w-[30%]" />
              <th scope="col" className="py-1 font-bold text-slate">Predicted fraud</th>
              <th scope="col" className="py-1 font-bold text-slate">Predicted legit</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            <tr>
              <th scope="row" className="py-1 pr-1 text-right font-bold text-slate">Actual fraud</th>
              <td className="rounded-l-lg bg-ice px-1 py-1.5">
                <span className="block text-[10px] text-slate">TP</span><b>{fmtInt(cm.tp)}</b>
              </td>
              <td className="rounded-r-lg bg-mist px-1 py-1.5">
                <span className="block text-[10px] text-slate">FN</span><b>{fmtInt(cm.fn)}</b>
              </td>
            </tr>
            <tr>
              <th scope="row" className="py-1 pr-1 text-right font-bold text-slate">Actual legit</th>
              <td className="rounded-l-lg bg-amber/15 px-1 py-1.5">
                <span className="block text-[10px] text-slate">FP</span><b>{fmtInt(cm.fp)}</b>
              </td>
              <td className="rounded-r-lg bg-mist px-1 py-1.5">
                <span className="block text-[10px] text-slate">TN</span><b>{fmtInt(cm.tn)}</b>
              </td>
            </tr>
          </tbody>
        </table>
      )}
      {!ci && <div className="mt-1 text-[11.5px] text-slate">No bootstrap interval exported for this model.</div>}
    </div>
  );
}

export function ModelComparisonPanel({ data }: { data: ModelComparisonData }) {
  const steps = data.testSteps
    ? `steps ${data.testSteps[0]}–${data.testSteps[1]}`
    : "the held-out test split";
  return (
    <div className="card p-4">
      <H n={3} right={<Pill tone="soft">metrics.json</Pill>}>Model comparison</H>
      {data.rows.length === 0 ? (
        <p className="text-[13.5px] leading-snug text-slate">
          No held-out model reports with confusion matrices are present in metrics.json.
          Re-run the notebook export, then reload Detect.
        </p>
      ) : (
        <>
          <p className="text-[12.5px] leading-snug text-slate">
            Held-out test {steps}; each model is read at its chosen threshold. Precision and recall
            show 95% bootstrap intervals
            {data.resamples ? ` from ${fmtInt(data.resamples)} resamples` : ""}.
          </p>

          {data.balanceChart.length > 0 && (
            <div className="mt-3 rounded-xl bg-mist/60 p-2.5">
              <div className="text-[14px] font-bold text-navy">With vs without balance columns</div>
              <div className="h-[170px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.balanceChart} margin={{ top: 16, right: 4, left: -24, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E3EDF4" />
                    <XAxis dataKey="metric" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 1]} tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(value, name) => [Number(value).toFixed(3), String(name)]} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="withoutBalances" name="Without balance columns" fill={C.teal} radius={[3, 3, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="withBalances" name="With balance columns (leakage)" fill={C.amber} radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              {data.prAucDifference !== null && (
                <div className="tabular-nums text-[11.5px] text-slate">
                  PR-AUC difference (leakage minus main): {data.prAucDifference >= 0 ? "+" : ""}
                  {data.prAucDifference.toFixed(3)} · metrics.json leakage.comparison
                </div>
              )}
            </div>
          )}

          <div className="mt-3 rounded-lg bg-ice px-3 py-2 text-[12.5px] leading-snug text-navy">
            <b>Why balance columns are excluded:</b> {data.balanceNote}
            {data.balanceColumns.length > 0 && (
              <span> Excluded columns: {data.balanceColumns.join(", ")}.</span>
            )}
          </div>

          <div className="mt-3 space-y-3">
            {data.rows.map((r) => <ModelRowCard key={r.id} row={r} />)}
          </div>
        </>
      )}
    </div>
  );
}
