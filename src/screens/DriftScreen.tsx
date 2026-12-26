import { AlertRateChart, HistogramChart, LabelDelayChart } from "../components/DriftCharts";
import { BenignCausesCard, DriftControls, DriftStatsTable, DriftSummaryCard } from "../components/DriftPanels";
import { EmptyState, ErrorState, LoadingState, RoleBadge } from "../components/ui";
import { useDrift } from "../hooks/useDrift";

export default function DriftScreen() {
  const {
    report, loading, error, retry,
    feature, setFeature, view, setView, delay, setDelay,
    scenarioName, setScenarioName, scenario,
    records, activeRecord, maxStep, cutoff,
    delayRows, alertDays, checks, setChecks,
  } = useDrift();

  return (
    <div className="flex min-h-full flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[27px] font-bold leading-tight text-navy">Monitor · Drift</h1>
        <RoleBadge stage="Monitor" role="statistics" />
      </div>
      <p className="text-[14px] text-slate">
        Compare windows on feature distributions and label-matured performance. Drift is statistics only; it is never proof of fraud. Use review to separate seasonality from genuine failure.
      </p>

      {loading && <LoadingState label="Loading drift statistics and label maturity from drift.json…" />}

      {!loading && error && <ErrorState title="Drift data could not be loaded" message={error} onRetry={retry} />}

      {!loading && !error && report && records.length === 0 && (
        <EmptyState
          title="No drift records in this view"
          message="No window pairs or seasonality-matched records were exported. Turn seasonality matching off or re-run the notebook export."
          actionLabel="Show raw window pairs"
          onAction={() => { setScenarioName(null); setView("observed"); }}
        />
      )}

      {!loading && !error && report && records.length > 0 && (
        <>
          <DriftControls
            report={report}
            features={records.map((r) => r.feature).filter((f, i, a) => a.indexOf(f) === i)}
            feature={feature}
            onFeatureChange={setFeature}
            view={view}
            onViewChange={(v) => { setView(v); setScenarioName(null); }}
            delay={delay}
            onDelayChange={setDelay}
            scenarioName={scenarioName}
            onScenarioChange={(name) => { setScenarioName(name); if (name === null) setView(view); }}
          />

          <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
            <div className="flex min-w-0 flex-col gap-4">
              {activeRecord && <HistogramChart record={activeRecord} maxStep={maxStep} cutoff={cutoff} />}
              <LabelDelayChart rows={delayRows} delay={delay} cutoff={cutoff} maxStep={maxStep} />
              <AlertRateChart days={alertDays} cutoff={cutoff} maxStep={maxStep} />
            </div>
            <div className="flex min-w-0 flex-col gap-4">
              <DriftSummaryCard records={records} maxStep={maxStep} cutoff={cutoff} />
              <DriftStatsTable records={records} view={view} cutoff={cutoff} maxStep={maxStep} />
              {scenario && (
                <p className="rounded-lg bg-amber/25 px-3 py-2 text-[13px] text-navy">
                  This scenario is synthetic ({scenario.name.replace(/_/g, " ")}). Its labels are unchanged; numbers describe the injected shift only.
                </p>
              )}
              <BenignCausesCard checks={checks} onToggle={(c) => setChecks({ ...checks, [c]: !checks[c] })} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
