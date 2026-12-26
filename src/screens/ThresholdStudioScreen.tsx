import {
  PRCurveCard,
  RecommendationCard,
  StudioInputsCard,
} from "../components/ThresholdStudioPanels";
import { EmptyState, ErrorState, LoadingState, RoleBadge } from "../components/ui";
import { useThresholdStudio } from "../hooks/useThresholdStudio";

export default function ThresholdStudioScreen({
  tick,
  onSendToGate,
}: {
  tick: number;
  onSendToGate: (threshold: number) => void;
}) {
  const {
    state,
    data,
    reload,
    capacity,
    setCapacity,
    costRatio,
    setCostRatio,
  } = useThresholdStudio(tick);

  if (state.status === "loading") {
    return (
      <div className="flex h-full min-h-0 flex-col gap-4" aria-busy="true">
        <span className="sr-only" role="status">Loading Threshold Studio metrics</span>
        <LoadingState label="Loading precision-recall curve and test split counts from metrics.json…" />
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="flex h-full items-center justify-center">
        <ErrorState
          title="Threshold Studio could not load metrics"
          message={state.message}
          onRetry={reload}
        />
      </div>
    );
  }

  if (!data || data.points.length === 0 || !data.recommended) {
    return (
      <div className="flex h-full items-center justify-center">
        <EmptyState
          title="No precision-recall curve points available"
          message="metrics.json did not contain pr_curve.points. Re-run the notebook export, then retry."
          actionLabel="Retry loading"
          onAction={reload}
        />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto pr-1">
      <div className="flex flex-wrap items-center gap-3">
        <RoleBadge stage="Threshold Studio" role="human decision support" />
        <span className="text-[12.5px] text-slate">
          Cost ratio and analyst capacity are user assumptions; PR curve and test counts come from
          metrics.json.
        </span>
      </div>

      <StudioInputsCard
        capacity={capacity}
        onCapacityChange={setCapacity}
        costRatio={costRatio}
        onCostRatioChange={setCostRatio}
        defaultCapacity={data.defaultCapacity}
      />

      <div className="grid min-h-0 grid-cols-1 gap-4 xl:grid-cols-[1.1fr_1fr]">
        <PRCurveCard data={data} />
        <RecommendationCard
          data={data}
          capacity={capacity}
          costRatio={costRatio}
          onSendToGate={onSendToGate}
        />
      </div>
    </div>
  );
}
