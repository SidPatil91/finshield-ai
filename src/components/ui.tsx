import type { ReactNode } from "react";

export const C = { navy: "#0B2A43", teal: "#086694", cyan: "#6AE6ED", amber: "#F2A33A", slate: "#3F5B73", blue: "#1B8FC0", coral: "#C8472F" };
export const money = (n: number) => n.toLocaleString("en-IN");

export function Ico({ n }: { n: string }) {
  const d: Record<string, string> = { overview: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z", queue: "M4 6h16M4 12h16M4 18h10", case: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm5 12 5 5", drift: "M3 16c3-8 5-8 8-2s5 4 10-8", gate: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M8.5 12l2.5 2.5 4.5-5", play: "M7 4l13 8-13 8z", rolemap: "M12 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM5 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM19 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM10.5 8.5 6.5 15M13.5 8.5 17.5 15M7 18h10" };
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d[n]} /></svg>;
}

export type PillTone = "teal" | "amber" | "navy" | "outline" | "amberOutline" | "soft";
export function Pill({ children, tone = "teal" }: { children: ReactNode; tone?: PillTone }) {
  const t = { teal: "bg-teal text-white border-teal", amber: "bg-amber text-navy border-amber", navy: "bg-navy text-white border-navy", outline: "bg-white text-teal border-teal", amberOutline: "bg-white text-navy border-amber", soft: "bg-mist text-slate border-transparent" }[tone];
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-3 py-[3px] text-[13.5px] font-bold ${t}`}>{children}</span>;
}

export function BandChip({ b }: { b: string }) {
  return <Pill tone={b === "High" ? "amber" : b === "Medium" ? "amberOutline" : "outline"}>{b}</Pill>;
}

export function RoleBadge({ stage, role }: { stage: string; role: string }) {
  const dot = role === "ML" ? "bg-amber" : role === "graph logic" ? "bg-cyan" : role === "statistics" ? "bg-blue" : "bg-teal";
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#CFE0EC] bg-white px-3 py-1 text-[12px] font-bold text-slate shadow-sm">
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${dot}`} />
      <span className="text-navy">{stage}</span>
      <span aria-hidden="true" className="text-[#9FB8CB]">·</span>
      <span className="text-teal">{role}</span>
    </span>
  );
}

export function H({ n, children, right }: { n?: number; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-2.5 text-[17px] font-bold">{n && <span className="relative inline-flex h-8 w-8 items-center justify-center"><span className="absolute inset-[5px] rotate-45 rounded-[3px] bg-teal" /><span className="relative text-[14px] text-white">{n}</span></span>}{children}<span className="ml-auto">{right}</span></div>
  );
}

export function LoadingState({ label }: { label: string }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4" role="status" aria-live="polite">
      <p className="text-[14px] text-slate">{label}</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="card h-[104px] animate-pulse bg-mist/70" />)}
      </div>
      <div className="card min-h-[220px] flex-1 animate-pulse bg-mist/70" />
    </div>
  );
}

export function ErrorState({ title, message, onRetry }: { title: string; message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="card w-full max-w-[520px] p-5">
      <div className="text-[17px] font-bold text-navy">{title}</div>
      <p className="mt-1.5 text-[14px] leading-snug text-slate">{message}</p>
      <button onClick={onRetry} className="mt-4 rounded-xl bg-navy px-5 py-2.5 text-[14.5px] font-bold text-white transition hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">Retry loading</button>
    </div>
  );
}

export function EmptyState({ title, message, actionLabel, onAction }: { title: string; message: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <div className="card w-full max-w-[560px] p-5 text-center">
      <div className="text-[17px] font-bold text-navy">{title}</div>
      <p className="mx-auto mt-1.5 max-w-[460px] text-[14px] leading-snug text-slate">{message}</p>
      {actionLabel && onAction && (
        <button onClick={onAction} className="mt-4 rounded-xl bg-teal px-5 py-2.5 text-[14.5px] font-bold text-white transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy">{actionLabel}</button>
      )}
    </div>
  );
}
