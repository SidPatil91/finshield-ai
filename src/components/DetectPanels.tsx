import type { KeyboardEvent } from "react";
import type { AccountPair, DetectFilters, DetectRules, StatusFilter, TypeFilter } from "../hooks/useDetect";
import type { Alert } from "../types";
import { BandChip, C, H, money, Pill } from "./ui";

const inputCls = "rounded-xl border border-[#CFE0EC] bg-white px-3 py-1.5 text-[14px] text-navy outline-none focus:border-teal focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal";
const labelCls = "text-[12px] font-bold uppercase tracking-wider text-slate";

export function DetectFiltersBar({
  filters, onPatch, onReset, data, accountsLoading,
}: {
  filters: DetectFilters;
  onPatch: (patch: Partial<DetectFilters>) => void;
  onReset: () => void;
  data: { minStep: number; maxStep: number; effective: { hourMin: number; hourMax: number; riskMin: number; riskMax: number } };
  accountsLoading: boolean;
}) {
  const eff = data.effective;
  const num = (raw: string, fallback: number, lo: number, hi: number, int: boolean) => {
    if (raw.trim() === "") return null;
    const n = int ? parseInt(raw, 10) : parseFloat(raw);
    if (Number.isNaN(n)) return fallback;
    return Math.max(lo, Math.min(hi, n));
  };
  return (
    <div className="card p-3.5">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2.5">
        <label className="flex min-w-[220px] flex-1 flex-col gap-1">
          <span className={labelCls}>Alert id or account</span>
          <input
            value={filters.query}
            onChange={(e) => onPatch({ query: e.target.value })}
            placeholder="e.g. A-0001 or C1234567890"
            className={inputCls}
            aria-label="Filter by alert id or account"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className={labelCls}>Type</span>
          <select value={filters.type} onChange={(e) => onPatch({ type: e.target.value as TypeFilter })} className={inputCls}>
            <option value="All">All types</option>
            <option value="TRANSFER">TRANSFER</option>
            <option value="CASH_OUT">CASH_OUT</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className={labelCls}>Status</span>
          <select value={filters.status} onChange={(e) => onPatch({ status: e.target.value as StatusFilter })} className={inputCls}>
            <option value="All">All statuses</option>
            <option value="New">New</option>
            <option value="Reviewed">Reviewed</option>
          </select>
        </label>
        <label className="flex items-center gap-2 pb-1.5 text-[14px] font-bold">
          <input
            type="checkbox"
            checked={filters.alertsOnly}
            onChange={(e) => onPatch({ alertsOnly: e.target.checked })}
            className="h-4 w-4 accent-[#086694]"
          />
          Alerts only
        </label>
        <button onClick={onReset} className="ml-auto rounded-xl border border-[#CFE0EC] px-3.5 py-1.5 text-[13.5px] font-bold text-slate transition hover:bg-mist focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
          Reset filters
        </button>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-x-5 gap-y-2.5">
        <div className="flex items-end gap-2">
          <label className="flex flex-col gap-1">
            <span className={labelCls}>Hour from</span>
            <input
              type="number" inputMode="numeric" min={data.minStep} max={data.maxStep} step={1}
              value={filters.hourMin ?? data.minStep}
              onChange={(e) => onPatch({ hourMin: num(e.target.value, data.minStep, data.minStep, data.maxStep, true) })}
              className={`${inputCls} w-[92px] tabular-nums`}
            />
          </label>
          <span className="pb-2 text-slate">to</span>
          <label className="flex flex-col gap-1">
            <span className={labelCls}>Hour to</span>
            <input
              type="number" inputMode="numeric" min={data.minStep} max={data.maxStep} step={1}
              value={filters.hourMax ?? data.maxStep}
              onChange={(e) => onPatch({ hourMax: num(e.target.value, data.maxStep, data.minStep, data.maxStep, true) })}
              className={`${inputCls} w-[92px] tabular-nums`}
            />
          </label>
          <span className="pb-2 text-[12.5px] text-slate tabular-nums">range {eff.hourMin}–{eff.hourMax}</span>
        </div>
        <div className="flex items-end gap-2">
          <label className="flex flex-col gap-1">
            <span className={labelCls}>Risk min</span>
            <input
              type="number" inputMode="decimal" min={0} max={1} step={0.01}
              value={filters.riskMin ?? 0}
              onChange={(e) => onPatch({ riskMin: num(e.target.value, 0, 0, 1, false) })}
              className={`${inputCls} w-[92px] tabular-nums`}
            />
          </label>
          <span className="pb-2 text-slate">to</span>
          <label className="flex flex-col gap-1">
            <span className={labelCls}>Risk max</span>
            <input
              type="number" inputMode="decimal" min={0} max={1} step={0.01}
              value={filters.riskMax ?? 1}
              onChange={(e) => onPatch({ riskMax: num(e.target.value, 1, 0, 1, false) })}
              className={`${inputCls} w-[92px] tabular-nums`}
            />
          </label>
          <span className="pb-2 text-[12.5px] text-slate tabular-nums">applied {eff.riskMin.toFixed(2)}–{eff.riskMax.toFixed(2)}</span>
        </div>
        <span className="ml-auto pb-2 text-[12.5px] text-slate">
          {accountsLoading ? "Resolving origin and destination accounts from graph cases…" : "Account search uses nameOrig and nameDest from alerts.json."}
        </span>
      </div>
    </div>
  );
}

export function ModelSelectorPanel({
  names, activeName, onSelect, active, primaryModel,
}: {
  names: string[];
  activeName: string;
  onSelect: (name: string) => void;
  active: { name: string; description: string; m: Partial<import("../types").MetricAtThreshold>; usesBalanceColumns: boolean; usesIsFlaggedFraud: boolean } | null;
  primaryModel: string;
}) {
  const m = active?.m;
  const cells: { label: string; value: string }[] = [
    { label: "Precision", value: m?.precision !== undefined ? m.precision.toFixed(3) : "n/a" },
    { label: "Recall", value: m?.recall !== undefined ? m.recall.toFixed(3) : "n/a" },
    { label: "F1", value: m?.f1 !== undefined ? m.f1.toFixed(3) : "n/a" },
    { label: "PR-AUC", value: m?.pr_auc !== undefined ? m.pr_auc.toFixed(3) : "n/a" },
    { label: "Precision@K", value: m?.precision_at_k !== undefined ? m.precision_at_k.toFixed(3) : "n/a" },
    { label: "Alerts / day", value: m?.alerts_per_day !== undefined ? m.alerts_per_day.toFixed(1) : "n/a" },
  ];
  return (
    <div className="card p-4">
      <H n={1} right={<Pill tone="soft">metrics.json</Pill>}>Model</H>
      <label className="flex flex-col gap-1">
        <span className={labelCls}>Scoring model report</span>
        <select
          value={activeName}
          onChange={(e) => onSelect(e.target.value)}
          disabled={names.length === 0}
          className={inputCls}
          aria-label="Select model for the metric summary"
        >
          {names.length === 0 && <option value="">No models in metrics.json</option>}
          {names.map((n) => <option key={n} value={n}>{n}{n === primaryModel ? " (queue scores)" : ""}</option>)}
        </select>
      </label>
      {active && (
        <>
          <div className="mt-2 text-[13px] leading-snug text-slate">{active.description}</div>
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {cells.map((c) => (
              <div key={c.label} className="rounded-xl bg-mist px-2 py-1.5">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate">{c.label}</div>
                <div className="text-[17px] font-bold leading-tight tabular-nums">{c.value}</div>
              </div>
            ))}
          </div>
          <div className="mt-2 rounded-lg bg-ice px-2.5 py-1.5 text-[12px] leading-snug text-navy">
            {active.name === primaryModel
              ? "This is the model that produced the scores in alerts.json. Switching models changes the metric summary only; rows are not re-scored."
              : "This report is compared for context. Queue scores and filters stay on alerts.json; rows are not re-scored."}
            {(active.usesBalanceColumns || active.usesIsFlaggedFraud) && " Leakage flags: this report uses label-derived columns; treat it as a comparison, not a deployable model."}
          </div>
        </>
      )}
    </div>
  );
}

export function RuleSettingsPanel({
  rules, onPatch, onReset, excluded,
}: {
  rules: DetectRules;
  onPatch: (patch: Partial<DetectRules>) => void;
  onReset: () => void;
  excluded: number;
}) {
  return (
    <div className="card p-4">
      <H n={2} right={<button onClick={onReset} className="rounded-lg border border-[#CFE0EC] px-2.5 py-1 text-[12.5px] font-bold text-slate hover:bg-mist focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">Reset rules</button>}>Rule settings</H>
      <label className="block">
        <div className="flex items-center justify-between text-[13.5px] font-bold">
          <span>Score floor</span>
          <span className="tabular-nums">{rules.scoreFloor.toFixed(2)}</span>
        </div>
        <input
          type="range" min={0.5} max={1} step={0.01} value={rules.scoreFloor}
          onChange={(e) => onPatch({ scoreFloor: parseFloat(e.target.value) })}
          className="mt-1 w-full accent-[#086694]"
          aria-label="Rule score floor"
        />
        <div className="flex justify-between text-[11.5px] text-slate tabular-nums"><span>0.50</span><span>1.00</span></div>
      </label>
      <label className="mt-2.5 flex flex-col gap-1">
        <span className={labelCls}>Minimum amount</span>
        <input
          type="number" inputMode="numeric" min={0} step={1000}
          value={rules.minAmount}
          onChange={(e) => {
            const n = parseInt(e.target.value, 10);
            onPatch({ minAmount: Number.isNaN(n) ? 0 : Math.max(0, n) });
          }}
          className={`${inputCls} tabular-nums`}
        />
      </label>
      <div className="mt-3 space-y-2">
        <label className="flex cursor-pointer items-center gap-2 text-[14px]">
          <input
            type="checkbox" checked={rules.highBandOnly}
            onChange={(e) => onPatch({ highBandOnly: e.target.checked })}
            className="h-4 w-4 accent-[#086694]"
          />
          High risk band only (score ≥ 0.85)
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-[14px]">
          <input
            type="checkbox" checked={rules.keepReviewed}
            onChange={(e) => onPatch({ keepReviewed: e.target.checked })}
            className="h-4 w-4 accent-[#086694]"
          />
          Keep reviewed cases in the working list
        </label>
      </div>
      <div className="mt-3 rounded-lg bg-ice px-3 py-2 text-[12.5px] leading-snug text-navy">
        Rules narrow the working list and CSV export in this browser only. <b className="tabular-nums">{excluded}</b> queue row{excluded === 1 ? "" : "s"} excluded right now. Nothing is written back or re-scored.
      </div>
    </div>
  );
}

const MAX_ROWS = 200;

export function DetectTable({
  rows, total, allCount, accounts, accountsLoading, threshold, onOpen, onResetFilters, onExport, exportNote,
}: {
  rows: Alert[];
  total: number;
  allCount: number;
  accounts: Record<string, AccountPair>;
  accountsLoading: boolean;
  threshold: number;
  onOpen: (id: string) => void;
  onResetFilters: () => void;
  onExport: () => void;
  exportNote: string;
}) {
  const shown = rows.slice(0, MAX_ROWS);
  const onRowKey = (e: KeyboardEvent<HTMLTableRowElement>, id: string) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onOpen(id);
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const tr = e.currentTarget;
    const body = tr.parentElement;
    if (!body) return;
    const all = Array.from(body.querySelectorAll<HTMLTableRowElement>("tr[data-row]"));
    const idx = all.indexOf(tr);
    const next = all[e.key === "ArrowDown" ? idx + 1 : idx - 1];
    next?.focus();
  };
  return (
    <div className="card flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E3EDF4] px-5 py-3">
        <span className="mr-2 text-[17px] font-bold">Flagged transactions</span>
        <span className="text-[13px] text-slate tabular-nums">{total} of {allCount} shown by filters</span>
        <span className="text-[12.5px] text-slate">· Enter opens a row, ↑ ↓ moves</span>
        <span aria-live="polite" className="text-[12.5px] font-bold text-teal">{exportNote}</span>
        <button
          onClick={onExport}
          disabled={rows.length === 0}
          className="ml-auto rounded-xl bg-teal px-4 py-2 text-[13.5px] font-bold text-white transition hover:brightness-110 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
        >
          Export {rows.length} rows to CSV
        </button>
      </div>
      {rows.length === 0 ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
          <div className="text-[16px] font-bold text-navy">
            {allCount === 0 ? "No alerts at the current threshold" : "No rows match these filters and rules"}
          </div>
          <p className="max-w-[440px] text-[14px] leading-snug text-slate">
            {allCount === 0
              ? `alerts.json returned no rows at or above threshold ${threshold.toFixed(2)}. Reset the demo or lower the threshold through Trust Gate.`
              : `The queue has ${allCount} alert${allCount === 1 ? "" : "s"}, but none pass the current rules and filters. Widen the score floor or reset filters to see them.`}
          </p>
          {allCount > 0 && (
            <button onClick={onResetFilters} className="mt-1 rounded-xl border border-teal px-4 py-1.5 text-[14px] font-bold text-teal hover:bg-mist focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy">
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full text-left text-[14.5px]">
            <thead className="sticky top-0 z-10 bg-mist text-[12px] uppercase tracking-wider text-slate">
              <tr>
                {["Alert / accounts", "Step", "Type", "Amount", "Risk", "Band", "Status"].map((h) => (
                  <th key={h} scope="col" className="whitespace-nowrap px-4 py-2.5 font-bold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((a) => {
                const acc = accounts[a.id];
                return (
                  <tr
                    key={a.id}
                    data-row
                    tabIndex={0}
                    onClick={() => onOpen(a.id)}
                    onKeyDown={(e) => onRowKey(e, a.id)}
                    className="cursor-pointer border-t border-[#E3EDF4] align-middle transition hover:bg-ice/70 focus:bg-ice focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal"
                  >
                    <td className="px-4 py-2">
                      <div className="font-bold text-teal">{a.id}</div>
                      <div className="max-w-[230px] truncate text-[12px] text-slate tabular-nums" title={acc ? `${acc.orig} → ${acc.dest}` : undefined}>
                        {acc && (acc.orig || acc.dest)
                          ? `${acc.orig} → ${acc.dest}`
                          : accountsLoading ? "resolving accounts…" : "accounts not in graph export"}
                      </div>
                    </td>
                    <td className="px-4 tabular-nums">{a.step}</td>
                    <td className="px-4">{a.type}</td>
                    <td className="px-4 tabular-nums">{money(a.amount)}</td>
                    <td className="px-4">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-16 rounded-full bg-mist">
                          <div className="h-2 rounded-full" style={{ width: `${Math.max(0, Math.min(1, a.riskScore)) * 100}%`, background: a.band === "High" ? C.amber : C.blue }} />
                        </div>
                        <span className="w-10 text-[13.5px] font-bold tabular-nums">{a.riskScore.toFixed(2)}</span>
                      </div>
                    </td>
                    <td className="px-4"><BandChip b={a.band} /></td>
                    <td className="px-4">{a.status === "Reviewed" ? <Pill tone="teal">Reviewed</Pill> : <Pill tone="outline">New</Pill>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {total > shown.length && (
            <div className="px-5 py-2 text-[12.5px] text-slate">
              Showing the first {shown.length} of {total} filtered rows for speed. CSV export includes all {total}.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
