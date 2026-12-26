import { ModelCardView, PrecisionMethodCard, RoleMapGrid } from "../components/RoleMapPanels";
import { EmptyState, ErrorState, LoadingState, RoleBadge } from "../components/ui";
import { useModelCard } from "../hooks/useModelCard";

export default function RoleMapScreen() {
  const { state, reload } = useModelCard();

  if (state.status === "loading") {
    return (
      <div className="flex h-full min-h-0 flex-col gap-4" aria-busy="true">
        <span className="sr-only" role="status">Loading AI role map and model card</span>
        <LoadingState label="Loading model_card.json and role map…" />
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="flex h-full items-center justify-center">
        <ErrorState
          title="AI Role Map and model card could not load"
          message={state.message}
          onRetry={reload}
        />
      </div>
    );
  }

  if (!state.data) {
    return (
      <div className="flex h-full items-center justify-center">
        <EmptyState
          title="No model card found"
          message="model_card.json returned no content. Re-run the notebook export, then reload this page."
          actionLabel="Retry loading"
          onAction={reload}
        />
      </div>
    );
  }

  const card = state.data;
  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-auto pr-1">
      <div className="flex flex-wrap items-center gap-2">
        <RoleBadge stage="AI Role Map" role="ML only in Detect · humans decide" />
        <span className="text-[12.5px] text-slate">Role map plus model card from model_card.json</span>
      </div>
      <RoleMapGrid />
      <PrecisionMethodCard card={card} />
      <ModelCardView card={card} />
    </div>
  );
}
