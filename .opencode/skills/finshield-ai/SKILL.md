---
name: finshield-ai
description: Build, extend and review the FinShield AI hackathon prototype (PaySim fraud detection, connected-evidence investigation, drift monitoring, reviewer feedback, Trust Gate threshold governance). Use for any work on the notebook, JSON data contract, React/TypeScript/Tailwind/Recharts screens, charts, alert statuses, ledger and audit log, Trust Gate approvals, UI polish, accessibility, or numbers used in the deck and demo.
---

# FinShield AI

## 1. What this product is
A closed loop for financial-crime intelligence: DETECT (ML scoring) -> CONNECT (graph evidence) -> MONITOR (drift, label-aware) -> FEEDBACK (reviewer outcomes) -> TRUST GATE (replay a proposed threshold, a human approves, audit log). People make every consequential decision. An anomaly, a graph link or a drift signal is a reason to investigate, never proof of fraud.

Screens: Overview, Detect (alert queue), Connect (case investigation), Monitor (drift), Feedback (ledger), Threshold Studio and Trust Gate, AI Role Map and model card.

## 2. Honesty rules (never break)
1. Never show a number that is not read from /public/data/*.json or computed from it.
2. Label anything simulated or synthetic on screen (simulated reviewer outcomes, synthetic device ids, simulated live feed).
3. ML is used in Detect scoring only. Drift is statistics. Connect is graph logic. Decisions are human. The AI Role Map says so.
4. Never write "drift confirmed". Use "Review recommended" or "No action".
5. No LLM, no paid API. The Case Story is template-based.
6. The main model never uses isFlaggedFraud or the balance columns. They appear only in the labelled leakage comparison.

## 3. Data
PaySim (Kaggle ealaxi/paysim1): about 6.36M rows, 744 hourly steps, about 0.13% fraud, fraud only in TRANSFER and CASH_OUT, no devices in fraud rows. Time split by step: train 1-500, validation 501-620, test 621-743. Never shuffle.

Contract (src/api.ts is the only code that reads data):
- alerts.json: id, step, type, amount, nameOrig, nameDest, score, label, reasons[]
- metrics.json: per-model PR-AUC, precision, recall, F1, precision@K, confusion matrix, intervals; PR curve; threshold curve; leakage comparison
- drift.json: per feature and window pair: psi, ks, pValue, wasserstein, histograms; seasonality-matched variants; alertRateByDay; scenarios
- graph.json: per alert, 1-2 hop neighbourhood (synthetic flag on device nodes)
- model_card.json: provenance, preprocessing, split, imbalance, limitations

## 4. Code architecture (container/presentation)
- src/api.ts: async data functions only. No fetch elsewhere.
- src/types.ts: all shared types. No `any`. Use `unknown` plus narrowing.
- src/hooks/: data and filter state (useAlerts, useDrift, useLedger).
- src/screens/<Screen>.tsx: containers; fetch, memoize, pass plain props.
- src/components/: presentational pieces (tables, charts, drawers, modals). They receive data, never fetch.
- Lazy-load heavy screens with React.lazy and Suspense; keep Recharts in its own chunk.
- Build must produce one index.html (vite-plugin-singlefile).

## 5. Alert statuses and ledger (audit-trust-gate rules)
Use discriminated unions, never loose strings:

```ts
type Outcome = "Suspicious" | "Likely legitimate" | "Needs review";
type AlertState =
  | { status: "open" }
  | { status: "investigating"; openedAt: string; by: Role }
  | { status: "resolved"; outcome: Outcome; note: string; at: string; by: Role };
type Role = "Investigator" | "Model-risk reviewer";
```
Rules:
- Handle every status with an exhaustive `switch` and a `never` check.
- The ledger and the audit log are append-only. Never edit or delete an entry. A correction is a new entry with `supersedes: <entryId>`. Display entries newest first, read-only, each with time, role, action and reason.
- Numeric columns use tabular-nums and right alignment.
- Trust Gate approval or override is high-impact. It requires: (a) the replay has been viewed for the current proposal; (b) a typed reason; (c) a confirmation dialog stating the change in plain words ("Threshold changes from 0.70 to 0.84. 2 fewer false alerts, 5 fewer confirmed cases caught."); (d) the Model-risk reviewer role; (e) buttons labelled "Cancel" and "Approve change". The dialog traps focus, closes on Escape, and returns focus to the trigger.
- Every approval or rejection writes one audit entry before the UI updates.

## 6. Charts (recharts-telemetry rules)
- Every chart sits in a parent with an explicit height (for example `h-[260px]`) and uses ResponsiveContainer width 100%, height 100%.
- Memoize series with useMemo keyed on the real inputs. Do not rebuild arrays in render.
- Turn off animation (`isAnimationActive={false}`) on charts that update with sliders or filters.
- Color tokens: window A blue #1B8FC0, window B amber #F2A33A, line teal #086694, threshold marker navy #0B2A43, severity: stable teal, watch amber, review coral #C8472F. Never rely on color alone: add labels, dashed versus solid lines, or markers.
- Tooltips: custom, readable, with units. Provide a visually hidden table or aria-label summary for each chart (title, what changed, the key number).
- Show the units, window ranges, label-matured line and sample size on every drift chart. Show case counts next to every percentage.

## 7. UI and UX craft (keep our identity, remove the generic look)
Identity: dark navy sidebar, light content, navy #0B2A43, teal #086694, cyan #6AE6ED, amber #F2A33A, slate #3F5B73, mist #EAF4FB. Arial. Diamond number badges and pill chips echo the WCE logo. No emojis, no stock imagery.
- Tokens: radius 12px cards, 8px inputs, full for pills; one shadow level; spacing on a 4px scale.
- Typography: clear hierarchy (screen title 27px, card title 17px, body 15px, caption 13px). Body at least 14px. `tabular-nums` for all numbers.
- Layout: group by task, one primary action per card, reading order matches visual order, nothing important only on hover.
- Motion: 150-250ms, ease-out, only to show change (screen enter, toast, value update). Respect `prefers-reduced-motion`.
- Every screen defines four states: loading (skeleton), empty (say what to do next), error (say what failed and how to retry), and populated.
- Copy: buttons are verbs ("Save to ledger", "Replay threshold"). Errors say what happened and what to do. Never blame the user.
- Accessibility (WCAG 2.2 AA): 4.5:1 text contrast, visible focus rings, full keyboard use (Enter opens a queue row, arrow keys move between rows), real table semantics, labelled inputs, `aria-live="polite"` for toasts, 24px minimum hit areas.

## 8. When to call other installed skills
Install once with `npx skills add jakubkrehel/skills` and `npx skills add AsyrafHussin/agent-skills` (choose the ones below).

| Situation | Load |
|---|---|
| Typing components, hooks, events, generics | typescript-react-patterns |
| Vite config, lazy loading, bundle size | react-vite-best-practices |
| Tailwind classes, v4 config, dark mode | tailwind-best-practices |
| Visual polish: radius, shadows, motion | better-ui, better-motion |
| Type scale, wrapping, numerals | better-typography |
| Palette, semantic tokens, contrast | better-colors |
| Keyboard, focus, ARIA, screen readers | better-accessibility |
| Layout structure, grouping, breakpoints | better-layout |
| Labels, errors, empty states, confirmations | better-writing |
| Preview every state of a component | state-machine |
| Review a change before finishing | interface-review |
| Distinctive look when starting a new surface | frontend-design |

## 9. Workflow for every task
1. State the judge question the change answers.
2. Change the data contract first if needed (notebook export), then api.ts, then the screen.
3. Compute, do not hard-code. Add a one-line caption saying what the number is and where it comes from.
4. Check the four states, keyboard use and contrast.
5. Run `npm run build`; confirm the single-file output opens.
6. Report: what changed, what is simulated, what is still missing.
