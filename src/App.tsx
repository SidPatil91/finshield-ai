import { lazy, Suspense, useEffect, useRef, useState } from "react";
import * as api from "./api";
import { EmptyState, Ico, Pill } from "./components/ui";

const OverviewScreen = lazy(() => import("./screens/OverviewScreen"));
const QueueScreen = lazy(() => import("./screens/QueueScreen"));
const CaseScreen = lazy(() => import("./screens/CaseScreen"));
const DriftScreen = lazy(() => import("./screens/DriftScreen"));
const GateScreen = lazy(() => import("./screens/GateScreen"));
const StudioScreen = lazy(() => import("./screens/ThresholdStudioScreen"));
const RoleMapScreen = lazy(() => import("./screens/RoleMapScreen"));

type Screen = "overview" | "queue" | "case" | "drift" | "studio" | "gate" | "rolemap";
const STAGES: { id: Screen; stage: string; label: string }[] = [
  { id: "queue", stage: "Detect", label: "Alert queue" }, { id: "case", stage: "Connect", label: "Case investigation" },
  { id: "drift", stage: "Monitor", label: "Drift monitor" }, { id: "gate", stage: "Feedback", label: "Ledger and Trust Gate" },
];
const TOUR: { screen: Screen; title: string; text: string }[] = [
  { screen: "queue", title: "1. Detect", text: "A baseline model and transparent rules score every transaction. The queue is ranked by risk." },
  { screen: "case", title: "2. Connect", text: "Open a flagged transaction: reason codes, related records, and every event in timestamp order." },
  { screen: "case", title: "3. Evidence, not proof", text: "Drag nodes, hover a link, or expand the second hop. Every link is a lead for the investigator." },
  { screen: "drift", title: "4. Monitor", text: "Move the window split. Window B has no matured labels, so only data change is claimed, never failure." },
  { screen: "case", title: "5. Feedback", text: "The reviewer records an outcome and a note. It lands in the audit ledger instantly." },
  { screen: "gate", title: "6. Trust Gate", text: "A proposed threshold is replayed on reviewed cases and matured labels before anything changes." },
  { screen: "gate", title: "7. A human decides", text: "Approve or reject. Every decision is written to the audit log. Nothing changes automatically." },
];

export default function App() {
  const [screen, setScreen] = useState<Screen>("overview"); const [sel, setSel] = useState<string | null>(null);
  const [tick, setTick] = useState(0); const [tour, setTour] = useState<number | null>(null); const [toast, setToast] = useState(""); const [q, setQ] = useState("");
  const [proposal, setProposal] = useState<{ value: number; nonce: number } | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const sidebarRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = sidebarRef.current;
    if (!el) return;
    if (sidebarOpen) el.removeAttribute("inert");
    else el.setAttribute("inert", "");
  }, [sidebarOpen]);
  const bump = () => setTick((t) => t + 1);
  const say = (m: string) => { setToast(m); setTimeout(() => setToast(""), 2600); };
  const open = (id: string) => { setSel(id); setScreen("case"); };
  const go = async (s: Screen) => {
    if (s === "case" && !sel) {
      try {
        const al = await api.getAlerts();
        if (al[0]) setSel(al[0].id);
      } catch (e: unknown) {
        say(e instanceof Error ? e.message : "Could not load alerts.json for the first alert.");
      }
    }
    setScreen(s);
  };
  const goTour = async (i: number) => {
    setTour(i);
    const target = TOUR[i].screen;
    if (target === "case") {
      try {
        const al = await api.getAlerts();
        if (al[0]) setSel(al[0].id);
        else say("alerts.json returned no alerts for this tour step.");
      } catch (e: unknown) {
        say(e instanceof Error ? e.message : "Could not load alerts.json for this tour step.");
      }
    }
    setScreen(target);
  };
  const sendToGate = (value: number) => {
    setProposal((p) => ({ value, nonce: (p?.nonce ?? 0) + 1 }));
    setScreen("gate");
    say(`Proposed threshold ${value.toFixed(2)} sent to Trust Gate for human review.`);
  };
  const cur = STAGES.findIndex((s) => s.id === screen);
  const title = screen === "rolemap" ? "AI Role Map" : screen === "studio" ? "Threshold Studio" : cur === -1 ? "Overview" : STAGES[cur].label;
  const subtitle = screen === "rolemap"
    ? "Where ML is used and how the model is documented · model_card.json"
    : screen === "studio"
      ? "Cost & capacity trade-off · user assumptions · sends proposal to Trust Gate"
      : cur === -1
        ? "Whole workflow at a glance · synthetic demo data"
        : `Stage ${cur + 1} of 4 · ${STAGES[cur].stage}`;
  return (
    <div className="flex h-screen min-h-0 w-full overflow-hidden">
      <aside
        ref={sidebarRef}
        id="app-sidebar"
        aria-label="Main navigation"
        aria-hidden={!sidebarOpen}
        className={`flex shrink-0 overflow-hidden bg-navy text-white transition-[width] duration-200 ease-out motion-reduce:transition-none ${sidebarOpen ? "w-[250px]" : "w-0"}`}
      >
        <div className="flex h-full w-[250px] shrink-0 flex-col overflow-y-auto p-5">
        <div className="mb-9 flex items-center gap-3"><span className="relative inline-block h-10 w-10"><span className="absolute inset-1.5 rotate-45 rounded-[3px] bg-teal" /><span className="absolute inset-[13px] rotate-45 rounded-[2px] bg-cyan" /></span><div><div className="text-[20px] font-bold leading-none">FinShield AI</div><div className="mt-1 text-[12.5px] text-cyan">Financial crime intelligence</div></div></div>
        <button onClick={() => go("overview")} className={`group relative mb-3 flex items-center gap-3 rounded-xl px-3.5 py-3 text-left transition ${screen === "overview" ? "bg-white/12 text-white" : "text-white/70 hover:bg-white/8 hover:text-white"}`}>
          {screen === "overview" && <span className="absolute left-0 top-2 bottom-2 w-1 rounded-full bg-amber" />}
          <span className={screen === "overview" ? "text-amber" : "text-cyan"}><Ico n="overview" /></span>
          <span><span className="block text-[11.5px] font-bold uppercase tracking-wider text-white/50">Start here</span><span className="block text-[15px] font-bold leading-tight">Overview</span></span>
        </button>
        <div className="mb-2 text-[12px] uppercase tracking-[2px] text-white/50">Workflow</div>
        <nav className="flex flex-col gap-1.5">{STAGES.map((s, i) => (
          <button key={s.id} onClick={() => go(s.id)} className={`group relative flex items-center gap-3 rounded-xl px-3.5 py-3 text-left transition ${screen === s.id ? "bg-white/12 text-white" : "text-white/70 hover:bg-white/8 hover:text-white"}`}>
            {screen === s.id && <span className="absolute left-0 top-2 bottom-2 w-1 rounded-full bg-amber" />}
            <span className={screen === s.id ? "text-amber" : "text-cyan"}><Ico n={s.id} /></span>
            <span><span className="block text-[11.5px] font-bold uppercase tracking-wider text-white/50">{i + 1} · {s.stage}</span><span className="block text-[15px] font-bold leading-tight">{s.label}</span></span>
          </button>))}</nav>
        <button onClick={() => go("studio")} className={`group relative mt-3 flex items-center gap-3 rounded-xl px-3.5 py-3 text-left transition ${screen === "studio" ? "bg-white/12 text-white" : "text-white/70 hover:bg-white/8 hover:text-white"}`}>
          {screen === "studio" && <span className="absolute left-0 top-2 bottom-2 w-1 rounded-full bg-amber" />}
          <span className={screen === "studio" ? "text-amber" : "text-cyan"}><Ico n="gate" /></span>
          <span><span className="block text-[11.5px] font-bold uppercase tracking-wider text-white/50">Governance</span><span className="block text-[15px] font-bold leading-tight">Threshold Studio</span></span>
        </button>
        <button onClick={() => go("rolemap")} className={`group relative mt-1.5 flex items-center gap-3 rounded-xl px-3.5 py-3 text-left transition ${screen === "rolemap" ? "bg-white/12 text-white" : "text-white/70 hover:bg-white/8 hover:text-white"}`}>
          {screen === "rolemap" && <span className="absolute left-0 top-2 bottom-2 w-1 rounded-full bg-amber" />}
          <span className={screen === "rolemap" ? "text-amber" : "text-cyan"}><Ico n="rolemap" /></span>
          <span><span className="block text-[11.5px] font-bold uppercase tracking-wider text-white/50">Reference</span><span className="block text-[15px] font-bold leading-tight">AI Role Map</span></span>
        </button>
        <div className="mt-auto space-y-2.5">
          <button onClick={() => goTour(0)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber px-3 py-3 text-[15px] font-bold text-navy shadow-lg transition hover:brightness-105"><Ico n="play" />Guided demo</button>
          <button onClick={async () => { await api.resetDemo(); setSel(null); setScreen("queue"); setTour(null); bump(); say("Demo reset"); }} className="w-full rounded-xl border border-white/30 px-3 py-2 text-[14px] font-bold text-white/90 hover:bg-white/10">Reset demo</button>
          <div className="rounded-xl bg-white/8 p-3 text-[12.5px] leading-snug text-white/70">A person decides every consequential step. Nothing changes automatically.</div>
        </div>
        </div>
      </aside>
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-5 px-8 pt-5 pb-2">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-expanded={sidebarOpen}
            aria-controls="app-sidebar"
            aria-label={sidebarOpen ? "Collapse navigation sidebar" : "Expand navigation sidebar"}
            title={sidebarOpen ? "Collapse navigation" : "Expand navigation"}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#CFE0EC] bg-white text-navy shadow-sm transition hover:bg-mist focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
          >
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={`transition-transform duration-200 motion-reduce:transition-none ${sidebarOpen ? "" : "rotate-180"}`}>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <div><h1 className="text-[27px] font-bold leading-none">{title}</h1><div className="mt-1 text-[13.5px] text-slate">{subtitle}</div></div>
          {screen !== "rolemap" && <div className="ml-8 hidden items-center gap-1.5 xl:flex">{STAGES.map((s, i) => (<div key={s.id} className="flex items-center gap-1.5"><button onClick={() => go(s.id)} className={`rounded-full px-3 py-1 text-[13px] font-bold transition ${i === cur ? "bg-navy text-white" : i < cur ? "bg-teal/15 text-teal" : "bg-white text-slate border border-[#CFE0EC]"}`}>{s.stage}</button>{i < 3 && <span className="h-[2px] w-5 rounded bg-[#B9D0E0]" />}</div>))}</div>}
          <div className="ml-auto flex items-center gap-3"><input value={q} onChange={(e) => { setQ(e.target.value); if (screen !== "queue") setScreen("queue"); }} placeholder="Search alert id" className="w-44 rounded-full border border-[#CFE0EC] bg-white px-4 py-1.5 text-[14px] outline-none focus:border-teal" /><Pill tone="outline">Synthetic demo data</Pill><Pill tone="navy">Reviewer: Investigator</Pill></div>
        </header>
        <div key={screen + (sel ?? "")} className="fade-up min-h-0 flex-1 overflow-y-auto px-8 pb-2 pt-3">
          <Suspense fallback={null}>
            {screen === "overview" && <OverviewScreen tick={tick} onGoDetect={() => go("queue")} />}
            {screen === "queue" && <QueueScreen tick={tick} open={open} q={q} />}
            {screen === "case" && sel && <CaseScreen id={sel} tick={tick} onSaved={(m) => { bump(); say(m); }} />}
            {screen === "case" && !sel && (
              <div className="flex min-h-[320px] items-center justify-center">
                <EmptyState
                  title="No alert selected"
                  message="alerts.json has no alert available to open. Retry loading or pick an alert from the Detect queue."
                  actionLabel="Retry Connect"
                  onAction={() => go("case")}
                />
              </div>
            )}
            {screen === "drift" && <DriftScreen />}
            {screen === "studio" && <StudioScreen tick={tick} onSendToGate={sendToGate} />}
            {screen === "gate" && <GateScreen tick={tick} proposedThreshold={proposal} onChange={(m) => { bump(); say(m); }} />}
            {screen === "rolemap" && <RoleMapScreen />}
          </Suspense>
        </div>
        <footer className="px-8 py-2.5 text-[12.5px] text-slate">An anomaly, a graph link or a drift signal is a reason to investigate, never proof of financial crime.</footer>
        {toast && <div className="fade-up absolute bottom-12 right-8 z-20 rounded-xl bg-navy px-5 py-3 text-[14.5px] font-bold text-white shadow-xl"><span className="mr-2 text-amber">&#9670;</span>{toast}</div>}
        {tour !== null && (
          <div className="fade-up absolute bottom-12 left-1/2 z-30 w-[640px] -translate-x-1/2 rounded-2xl border border-amber bg-navy p-5 text-white shadow-2xl">
            <div className="flex items-center gap-2"><span className="text-[19px] font-bold text-amber">{TOUR[tour].title}</span><button onClick={() => setTour(null)} className="ml-auto text-[13px] text-white/60 hover:text-white">Close</button></div>
            <p className="mt-1.5 text-[15.5px] leading-snug text-white/90">{TOUR[tour].text}</p>
            <div className="mt-3 flex items-center gap-2">{TOUR.map((_, i) => <span key={i} className={`h-2 rounded-full transition-all ${i === tour ? "w-7 bg-amber" : "w-2 bg-white/30"}`} />)}
              <div className="ml-auto flex gap-2"><button disabled={tour === 0} onClick={() => goTour(tour - 1)} className="rounded-lg border border-white/30 px-4 py-1.5 text-[14px] font-bold disabled:opacity-30">Back</button><button onClick={() => (tour === TOUR.length - 1 ? setTour(null) : goTour(tour + 1))} className="rounded-lg bg-amber px-5 py-1.5 text-[14px] font-bold text-navy">{tour === TOUR.length - 1 ? "Finish" : "Next"}</button></div></div>
          </div>)}
      </main>
    </div>
  );
}
