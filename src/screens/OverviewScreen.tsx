import {
  ActivityCard, DriftSummaryCard, ModelMetricsCard, OverviewKpis, RiskDistributionCard,
} from "../components/OverviewPanels";
import { EmptyState, ErrorState, LoadingState, RoleBadge } from "../components/ui";
import { useOverview } from "../hooks/useOverview";

export default function OverviewScreen({ tick, onGoDetect }: { tick: number; onGoDetect: () => void }) {
  const { state, data, reload } = useOverview(tick);

  if (state.status === "loading") {
    return (
      <div className="flex h-full min-h-0 flex-col gap-4" aria-busy="true">
        <span className="sr-only" role="status">Loading overview data</span>
        <LoadingState label="Loading overview from alerts, metrics and drift data…" />
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="flex h-full items-center justify-center">
        <ErrorState
          title="Overview could not load its data"
          message={state.message}
          onRetry={reload}
        />
      </div>
    );
  }

  if (!data || data.alerts.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <EmptyState
          title="No alerts at the current threshold"
          message={
            data && data.threshold !== undefined
              ? `alerts.json returned no rows at or above threshold ${data.threshold.toFixed(2)}. Reset the demo or lower the threshold through Trust Gate, then return here.`
              : "alerts.json returned no rows. Reset the demo or open Detect to check the threshold."
          }
          actionLabel="Open Detect"
          onAction={onGoDetect}
        />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-auto pr-1">
      <div><RoleBadge stage="Overview" role="ML only in Detect · humans decide" /></div>
      <OverviewKpis d={data} />
      <div className="grid min-h-[240px] flex-1 grid-cols-1 gap-4 xl:grid-cols-[1.35fr_1fr]">
        <ActivityCard d={data} />
        <RiskDistributionCard d={data} />
      </div>
      <div className="grid min-h-[250px] flex-1 grid-cols-1 gap-4 xl:grid-cols-[1.2fr_1fr]">
        <DriftSummaryCard d={data} />
        <ModelMetricsCard d={data} />
      </div>
      <div className="text-[12px] text-slate">
        Every figure is computed from alerts.json, metrics.json, drift.json and the in-session review ledger. Synthetic PaySim demo data; pre-final review counts are simulated.
      </div>
    </div>
  );
}
