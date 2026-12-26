import type { DriftResponse } from "../types";
import type { DriftRecord, DriftView, LabelDelay } from "../hooks/useDrift";
import { LABEL_DELAYS, featureLabel } from "../hooks/useDrift";
import { Gauge } from "./Gauge";
import { C, H, Pill } from "./ui";

const CAUSES = [
  "Seasonality (festival, salary cycle or time of day)",
  "New product or service launched",
  "Sampling or window size effect",
  "Data quality or logging change",
];

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal";

function DecisionPill({ status }: { status: DriftRecord["status"] }) {
  const review = status === "Review recommended";
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-[3px] text-[13px] font-bold ${
        review ? "border-[#C8472F] bg-[#FBEAE6] text-navy" : "border-teal bg-mist text-teal"
      }`}
    >
      <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full" style={{ background: review ? "#C8472F" : C.teal }} />
      {review ? "Review recommended" : "No action"}
    </span>
  );
}

export function DriftControls({
  report, features, feature, onFeatureChange, view, onViewChange,
  delay, onDelayChange, scenarioName, onScenarioChange,
}: {
  report: DriftResponse;
  features: string[];
  feature: string;
  onFeatureChange: (f: string) => void;
  view: DriftView;
  onViewChange: (v: DriftView) => void;
  delay: LabelDelay;
  onDelayChange: (d: LabelDelay) => void;
  scenarioName: string | null;
  onScenarioChange: (name: string | null) => void;
}) {
  const delayIdx = LABEL_DELAYS.indexOf(delay);
  return (
    <section className="card flex flex-col gap-4 p-4" aria-label="Drift controls">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span className="text-[15px] font-bold text-navy">Scenario</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Scenario switcher">
          <button
            type="button"
            aria-pressed={scenarioName === null}
            onClick={() => onScenarioChange(null)}
            className={`min-h-6 rounded-full border px-3.5 py-1.5 text-[13.5px] font-bold transition ${FOCUS} ${scenarioName === null ? "border-navy bg-navy text-white" : "border-teal bg-white text-teal hover:bg-mist"}`}
          >
            Observed windows (PaySim)
          </button>
          {report.scenarios.map((s) => {
            const active = scenarioName === s.name;
            return (
              <button
                key={s.name}
                type="button"
                aria-pressed={active}
                onClick={() => onScenarioChange(s.name)}
                className={`min-h-6 rounded-full border px-3.5 py-1.5 text-[13.5px] font-bold capitalize transition ${FOCUS} ${active ? "border-navy bg-navy text-white" : "border-teal bg-white text-teal hover:bg-mist"}`}
              >
                {s.name.replace(/_/g, " ")} <span className="ml-1 text-[11.5px] font-bold uppercase tracking-wide">synthetic</span>
              </button>
            );
          })}
        </div>
      </div>

      {scenarioName === null ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <span className="text-[15px] font-bold text-navy">Comparison</span>
          <button
            type="button"
            role="switch"
            aria-checked={view === "seasonality"}
            onClick={() => onViewChange(view === "seasonality" ? "observed" : "seasonality")}
            className={`inline-flex min-h-6 items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13.5px] font-bold transition ${FOCUS} ${view === "seasonality" ? "border-teal bg-teal text-white" : "border-[#9FB8CB] bg-white text-slate hover:bg-mist"}`}
          >
            <span aria-hidden="true" className={`relative inline-block h-3.5 w-7 rounded-full ${view === "seasonality" ? "bg-white/40" : "bg-[#CFE0EC]"}`}>
              <span className={`absolute top-0.5 h-2.5 w-2.5 rounded-full transition ${view === "seasonality" ? "left-3.5 bg-white" : "left-0.5 bg-slate"}`} />
            </span>
            Seasonality-matched: {view === "seasonality" ? "On" : "Off"}
          </button>
          <span className="text-[13px] text-slate">
            {view === "seasonality" ? report.seasonalityMatchedDefinition : "Raw windows; hour-of-day and type mix can differ."}
          </span>
        </div>
      ) : (
        <p className="rounded-lg bg-amber/25 px-3 py-2 text-[13.5px] text-navy">
          Synthetic scenario: {report.scenarios.find((s) => s.name === scenarioName)?.description}
        </p>
      )}

      {scenarioName === null && features.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[15px] font-bold text-navy">Feature</span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Feature chart selector">
            {features.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={feature === f}
                onClick={() => onFeatureChange(f)}
                className={`min-h-6 rounded-full border px-3.5 py-1.5 text-[13.5px] font-bold transition ${FOCUS} ${feature === f ? "border-navy bg-navy text-white" : "border-teal bg-white text-teal hover:bg-mist"}`}
              >
                {featureLabel(f)}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label htmlFor="label-delay" className="text-[15px] font-bold text-navy">Label delay</label>
        <input
          id="label-delay"
          type="range"
          min={0}
          max={LABEL_DELAYS.length - 1}
          step={1}
          value={delayIdx < 0 ? 0 : delayIdx}
          aria-valuetext={`${delay} steps`}
          aria-describedby="label-delay-hint"
          onChange={(e) => onDelayChange(LABEL_DELAYS[parseInt(e.target.value, 10)] ?? 0)}
          className={`w-48 accent-[#086694] ${FOCUS}`}
        />
        <div className="flex gap-2" role="group" aria-label="Label delay presets">
          {LABEL_DELAYS.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={delay === d}
              onClick={() => onDelayChange(d)}
              className={`min-h-6 min-w-11 rounded-full border px-3 py-1 text-[13px] font-bold tabular-nums transition ${FOCUS} ${delay === d ? "border-teal bg-teal text-white" : "border-[#9FB8CB] bg-white text-slate hover:bg-mist"}`}
            >
              {d}
            </button>
          ))}
        </div>
        <span className="text-[13px] font-bold text-navy tabular-nums">{delay} steps</span>
        <span id="label-delay-hint" className="text-[13px] text-slate">{report.labelDelay.definition}</span>
      </div>
    </section>
  );
}

export function DriftSummaryCard({ records, maxStep, cutoff }: { records: DriftRecord[]; maxStep: number; cutoff: number }) {
  const flagged = records.filter((r) => r.status === "Review recommended");
  const status = flagged.length > 0 ? "Review recommended" : "No action";
  const lead = flagged[0] ?? records[0];
  const review = status === "Review recommended";
  return (
    <section className="card p-4" aria-label="Drift status summary">
      <H n={1} right={<DecisionPill status={status} />}>Drift signal</H>
      {lead && !lead.matchingVariable ? (
        <div className="mx-auto w-[72%]"><Gauge v={lead.psi} /></div>
      ) : null}
      <p className="mt-2 text-[14px] leading-snug text-slate">
        {flagged.length > 0
          ? `${flagged.length} of ${records.length} compared features cross the PSI or KS review threshold. A reason to look, not a verdict.`
          : `None of the ${records.length} compared features cross the PSI or KS review threshold in this view.`}
      </p>
      <p className="mt-1 text-[13px] text-slate tabular-nums">
        Labels matured up to step {cutoff} of {maxStep}. Drift is a statistical comparison only; it never confirms fraud.
      </p>
    </section>
  );
}

export function DriftStatsTable({ records, view, cutoff, maxStep }: { records: DriftRecord[]; view: DriftView; cutoff: number; maxStep: number }) {
  const anyReview = records.some((r) => r.status === "Review recommended");
  const summary = anyReview
    ? `${records.filter((r) => r.status === "Review recommended").length} of ${records.length} features are marked Review recommended; the rest are No action.`
    : `All ${records.length} features are marked No action.`;
  return (
    <section className="card p-4" aria-label="Drift statistics table">
      <H n={2} right={<span className="text-[13px] font-normal text-slate">{view === "seasonality" ? "Seasonality-matched pairs" : "Raw window pairs"}</span>}>
        Drift statistics
      </H>
      <div className="overflow-x-auto rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal" tabIndex={0} role="region" aria-label="Scrollable drift statistics table">
        <table className="w-full border-collapse text-[13.5px]">
          <caption className="sr-only">
            Drift statistics by feature: PSI, KS, p-value, Wasserstein distance and status. Labels matured up to step {cutoff} of {maxStep}. {summary}
          </caption>
          <thead>
            <tr className="border-b border-[#CFE0EC] text-left text-[12.5px] uppercase tracking-wide text-slate">
              <th scope="col" className="py-2 pr-2 font-bold">Feature</th>
              <th scope="col" className="py-2 pr-2 font-bold">Window A steps (n)</th>
              <th scope="col" className="py-2 pr-2 font-bold">Window B steps (n)</th>
              <th scope="col" className="py-2 pr-2 text-right font-bold">PSI</th>
              <th scope="col" className="py-2 pr-2 text-right font-bold">KS</th>
              <th scope="col" className="py-2 pr-2 text-right font-bold">p-value</th>
              <th scope="col" className="py-2 pr-2 text-right font-bold">Wasserstein</th>
              <th scope="col" className="py-2 font-bold">Status</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r) => (
              <tr key={r.key} className="border-b border-[#EAF4FB] align-top">
                <th scope="row" className="py-2.5 pr-2 text-left font-bold text-navy">
                  {featureLabel(r.feature)}
                  {r.synthetic && <span className="ml-1.5 text-[11.5px] font-bold uppercase text-slate">synthetic</span>}
                  {r.note && <div className="mt-0.5 max-w-[260px] text-[12px] font-normal leading-snug text-slate">{r.note}</div>}
                </th>
                <td className="py-2.5 pr-2 tabular-nums text-navy">{r.windowA.start}–{r.windowA.end} ({r.windowA.n.toLocaleString("en-IN")})</td>
                <td className="py-2.5 pr-2 tabular-nums text-navy">{r.windowB.start}–{r.windowB.end} ({r.windowB.n.toLocaleString("en-IN")})</td>
                {r.matchingVariable ? (
                  <td colSpan={4} className="py-2.5 pr-2 text-[13px] text-slate">Matched by design — no residual shift measured</td>
                ) : (
                  <>
                    <td className="py-2.5 pr-2 text-right tabular-nums text-navy">{r.psi.toFixed(4)}</td>
                    <td className="py-2.5 pr-2 text-right tabular-nums text-navy">{r.ks.toFixed(4)}</td>
                    <td className="py-2.5 pr-2 text-right tabular-nums text-navy">{r.pValue < 0.0001 ? "<0.0001" : r.pValue.toFixed(4)}</td>
                    <td className="py-2.5 pr-2 text-right tabular-nums text-navy">{r.wasserstein.toFixed(4)}</td>
                  </>
                )}
                <td className="py-2.5"><DecisionPill status={r.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[13px] leading-snug text-slate">
        Units: PSI, KS and Wasserstein are on raw feature values for {featureLabel("amount")} (currency), score (0–1) or counts. Threshold rule from the export: PSI &gt; 0.20 or KS &gt; 0.20. {summary}
      </p>
    </section>
  );
}

export function BenignCausesCard({ checks, onToggle }: { checks: Record<string, boolean>; onToggle: (cause: string) => void }) {
  const checked = CAUSES.filter((c) => checks[c]).length;
  return (
    <section className="card p-4" aria-label="Possible benign causes checklist">
      <H n={3} right={<span className="text-[13px] font-normal text-slate tabular-nums">{checked} of {CAUSES.length} checked</span>}>Possible benign causes</H>
      <p className="mb-2 text-[13px] text-slate">Rule out routine explanations before treating a drift signal as a reason to investigate.</p>
      {CAUSES.map((c) => (
        <label key={c} className="mb-1.5 flex min-h-7 cursor-pointer items-center gap-3 rounded-md px-1 text-[14px] text-navy hover:bg-mist has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-teal">
          <input type="checkbox" checked={!!checks[c]} onChange={() => onToggle(c)} className="h-5 w-5 accent-[#086694]" />
          <span>{c}</span>
        </label>
      ))}
    </section>
  );
}
