import { useEffect, useState } from "react";
import { DetectFiltersBar, DetectTable, ModelSelectorPanel, RuleSettingsPanel } from "../components/DetectPanels";
import { ModelComparisonPanel } from "../components/ModelComparisonPanel";
import { LiveScoring, ScoreDistribution } from "../components/QueuePanels";
import { EmptyState, ErrorState, LoadingState, RoleBadge } from "../components/ui";
import { buildCsv, downloadCsv, useDetect } from "../hooks/useDetect";
import { useLiveScoring } from "../hooks/useLiveScoring";
import { useModelComparison } from "../hooks/useModelComparison";

export default function QueueScreen({ tick, open, q }: { tick: number; open: (id: string) => void; q: string }) {
  const {
    state, reload, data, accounts, accountsLoading, modelNames, setModelName,
    filters, patchFilters, resetFilters, rules, patchRules, resetRules,
  } = useDetect(tick);
  const live = useLiveScoring();
  const comparison = useModelComparison();
  const [exportNote, setExportNote] = useState("");

  useEffect(() => {
    if (q.trim() !== "") patchFilters({ query: q });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  if (state.status === "loading") {
    return <LoadingState label="Loading alerts, model metrics and threshold…" />;
  }

  if (state.status === "error") {
    return (
      <div className="flex h-full items-center justify-center">
        <ErrorState title="Detect could not load its data" message={state.message} onRetry={reload} />
      </div>
    );
  }

  if (!data) return null;

  if (data.allCount === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <EmptyState
          title="No alerts in the queue"
          message={`alerts.json returned no rows at or above threshold ${data.threshold.toFixed(2)}. Reset the demo or lower the threshold through Trust Gate, then reload.`}
          actionLabel="Retry loading"
          onAction={reload}
        />
      </div>
    );
  }

  const onExport = () => {
    if (!data) return;
    const csv = buildCsv(data.rows, accounts, data.threshold);
    const modelPart = (data.activeModel?.name ?? "alerts").replace(/[^a-zA-Z0-9_-]+/g, "-");
    downloadCsv(`finshield-detect-${modelPart}-${data.rows.length}-rows.csv`, csv);
    setExportNote(`Exported ${data.rows.length} row${data.rows.length === 1 ? "" : "s"} to CSV.`);
  };

  return (
    <div className="grid h-full min-h-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex min-h-0 flex-col gap-3">
        <div><RoleBadge stage="Detect" role="ML" /></div>
        <DetectFiltersBar
          filters={filters}
          onPatch={(patch) => {
            patchFilters(patch);
            setExportNote("");
          }}
          onReset={() => {
            resetFilters();
            setExportNote("");
          }}
          data={data}
          accountsLoading={accountsLoading}
        />
        <DetectTable
          rows={data.rows}
          total={data.rows.length}
          allCount={data.allCount}
          accounts={accounts}
          accountsLoading={accountsLoading}
          threshold={data.threshold}
          onOpen={open}
          onResetFilters={resetFilters}
          onExport={onExport}
          exportNote={exportNote}
        />
      </div>
      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain pr-1">
        <ModelSelectorPanel
          names={modelNames}
          activeName={data.activeModel?.name ?? ""}
          onSelect={(name) => {
            setModelName(name);
            setExportNote("");
          }}
          active={data.activeModel}
          primaryModel={data.primaryModel}
        />
        <RuleSettingsPanel
          rules={rules}
          onPatch={(patch) => {
            patchRules(patch);
            setExportNote("");
          }}
          onReset={() => {
            resetRules();
            setExportNote("");
          }}
          excluded={data.rulesExcluded}
        />
        {comparison.state.status === "loading" && (
          <div className="card h-[180px] animate-pulse bg-mist/70" role="status" aria-label="Loading model comparison" />
        )}
        {comparison.state.status === "error" && (
          <div className="card p-4" role="alert">
            <div className="text-[14px] font-bold text-navy">Model comparison could not load</div>
            <p className="mt-1 text-[12.5px] leading-snug text-slate">{comparison.state.message}</p>
            <button
              onClick={comparison.reload}
              className="mt-2 rounded-lg bg-navy px-3 py-1.5 text-[12.5px] font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            >
              Retry loading
            </button>
          </div>
        )}
        {comparison.state.status === "ready" && comparison.data && (
          <ModelComparisonPanel data={comparison.data} />
        )}
        <LiveScoring live={live} threshold={data.threshold} />
        <ScoreDistribution bins={data.scoreBins} threshold={data.threshold} />
      </div>
    </div>
  );
}
