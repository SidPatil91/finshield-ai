import { BenignCausesCard, DriftBinsCard, DriftControls, DriftSignalCard, DriftTrendCard, LabelMaturityCard } from "../components/DriftPanels";
import { RoleBadge } from "../components/ui";
import { useDrift } from "../hooks/useDrift";

export default function DriftScreen() {
  const { f, setF, split, setSplit, checks, setChecks, tip, setTip, d } = useDrift();
  if (!d) return null;
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div><RoleBadge stage="Monitor" role="statistics" /></div>
      <div className="grid min-h-0 flex-1 grid-cols-[1.55fr_1fr] gap-4">
        <div className="flex min-h-0 flex-col gap-4">
          <DriftControls feature={f} onFeatureChange={setF} split={split} onSplitChange={setSplit} />
          <DriftTrendCard d={d} split={split} />
          <DriftBinsCard bins={d.bins} />
        </div>
        <div className="flex min-h-0 flex-col gap-4">
          <DriftSignalCard d={d} />
          <LabelMaturityCard d={d} split={split} tip={tip} onCompare={() => { setTip(true); setTimeout(() => setTip(false), 2400); }} />
          <BenignCausesCard checks={checks} onToggle={(c) => setChecks({ ...checks, [c]: !checks[c] })} />
        </div>
      </div>
    </div>
  );
}
