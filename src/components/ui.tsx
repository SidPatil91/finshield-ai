import type { ReactNode } from "react";

export const C = { navy: "#0B2A43", teal: "#086694", cyan: "#6AE6ED", amber: "#F2A33A", slate: "#3F5B73", blue: "#1B8FC0", coral: "#C8472F" };
export const money = (n: number) => n.toLocaleString("en-IN");

export function Ico({ n }: { n: string }) {
  const d: Record<string, string> = { queue: "M4 6h16M4 12h16M4 18h10", case: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm5 12 5 5", drift: "M3 16c3-8 5-8 8-2s5 4 10-8", gate: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M8.5 12l2.5 2.5 4.5-5", play: "M7 4l13 8-13 8z" };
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

export function H({ n, children, right }: { n?: number; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-2.5 text-[17px] font-bold">{n && <span className="relative inline-flex h-8 w-8 items-center justify-center"><span className="absolute inset-[5px] rotate-45 rounded-[3px] bg-teal" /><span className="relative text-[14px] text-white">{n}</span></span>}{children}<span className="ml-auto">{right}</span></div>
  );
}
