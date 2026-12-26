import type { ReactNode } from "react";
import type { ModelCardResponse } from "../types";
import { H, Pill } from "./ui";

const fmtInt = (n: number) => n.toLocaleString("en-IN");
const fmtPct = (r: number) => `${(r * 100).toFixed(3)}%`;
const rangeText = (steps: number[]) =>
  steps.length >= 2 ? `steps ${steps[0]}–${steps[steps.length - 1]}` : `steps ${steps.join(", ")}`;

interface RoleInfo {
  stage: string;
  title: string;
  kind: "ML" | "graph logic" | "statistics" | "human";
  summary: string;
  detail: string;
  source: string;
}

const ROLES: RoleInfo[] = [
  {
    stage: "Detect",
    title: "ML scoring",
    kind: "ML",
    summary: "The main model scores transactions and ranks the alert queue for human review.",
    detail: "ML is used here only. Reason codes explain model ranking; they are not proof of fraud. The main model excludes balance columns and isFlaggedFraud.",
    source: "alerts.json · metrics.json · model_card.json",
  },
  {
    stage: "Connect",
    title: "Graph logic",
    kind: "graph logic",
    summary: "1–2 hop neighbourhoods link accounts and transactions using nameOrig and nameDest rules.",
    detail: "Links are deterministic graph traversal, not a model. Device ids are synthetic and tagged synthetic: true; links are leads, never proof.",
    source: "graph.json",
  },
  {
    stage: "Monitor",
    title: "Statistics",
    kind: "statistics",
    summary: "PSI, KS and Wasserstein compare window distributions; label maturity limits what can be claimed.",
    detail: "Statistical comparison only. Status is “Review recommended” or “No action”; drift is never confirmed.",
    source: "drift.json",
  },
  {
    stage: "Feedback",
    title: "Human review",
    kind: "human",
    summary: "An investigator reads the evidence, records an outcome and a note in the ledger.",
    detail: "The reviewer decides. Outcomes and notes stay in this browser session’s ledger; no model is trained or changed.",
    source: "in-session ledger · alerts.json",
  },
  {
    stage: "Trust Gate",
    title: "Human decision",
    kind: "human",
    summary: "A proposed threshold is replayed on matured rows; a human approves or rejects it.",
    detail: "Nothing changes automatically. Every decision is written to the audit log.",
    source: "audit log · replay over alerts.json",
  },
];

export function RoleMapGrid() {
  return (
    <section aria-label="AI role map">
      <div className="card mb-3 flex flex-wrap items-center gap-2 p-4">
        <h2 className="text-[17px] font-bold text-navy">Where AI is used</h2>
        <Pill tone="amber">ML only in Detect</Pill>
        <span className="text-[13px] leading-snug text-slate">
          Connect is graph logic, Monitor is statistics, Feedback and Trust Gate are human decisions.
        </span>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {ROLES.map((r) => (
          <article key={r.stage} className="card p-4">
            <div className="flex items-center gap-2">
              <span className="text-[12px] font-bold uppercase tracking-wider text-slate">{r.stage}</span>
              <Pill tone={r.kind === "ML" ? "amber" : r.kind === "human" ? "navy" : "outline"}>{r.kind}</Pill>
            </div>
            <h3 className="mt-1 text-[17px] font-bold leading-snug text-navy">{r.title}</h3>
            <p className="mt-1.5 text-[14px] leading-snug text-navy">{r.summary}</p>
            <p className="mt-1.5 text-[13px] leading-snug text-slate">{r.detail}</p>
            <div className="mt-2 text-[12px] text-slate">Source: {r.source}</div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function PrecisionMethodCard({ card }: { card: ModelCardResponse }) {
  const m = card.split.testMetricsAtChosenThreshold;
  const cm = m.confusion_matrix;
  const pDen = cm.tp + cm.fp;
  const rDen = cm.tp + cm.fn;
  const pCalc = pDen > 0 ? cm.tp / pDen : null;
  const rCalc = rDen > 0 ? cm.tp / rDen : null;
  return (
    <section className="card p-4">
      <H n={1} right={<Pill tone="soft">model_card.json</Pill>}>How precision is found</H>
      <p className="text-[13.5px] leading-snug text-navy">
        Precision is measured on the held-out test split ({rangeText(card.split.test.steps)}) at the chosen
        threshold <b className="tabular-nums">{card.split.threshold.toFixed(3)}</b>. It answers: when the
        model raises an alert, how often is the row truly fraud?
      </p>
      <div className="mt-3 rounded-xl bg-mist p-3">
        <div className="text-[12px] font-bold uppercase tracking-wider text-slate">Formula</div>
        <div className="mt-1 text-[15px] font-bold tabular-nums">Precision = TP / (TP + FP)</div>
        <div className="mt-2 text-[20px] font-bold tabular-nums text-navy">
          {fmtInt(cm.tp)} / ({fmtInt(cm.tp)} + {fmtInt(cm.fp)}) = {pCalc !== null ? pCalc.toFixed(3) : "n/a"}
        </div>
        <div className="mt-1 text-[12.5px] leading-snug text-slate tabular-nums">
          Stored test precision: {m.precision.toFixed(3)} · PR-AUC: {m.pr_auc.toFixed(3)} ·
          Recall = TP / (TP + FN) = {rCalc !== null ? rCalc.toFixed(3) : "n/a"}
        </div>
      </div>
      <table className="mt-3 w-full border-collapse text-center text-[12.5px]">
        <caption className="pb-1 text-left text-[12px] font-bold uppercase tracking-wider text-slate">
          Test confusion matrix from model_card.json
        </caption>
        <thead>
          <tr>
            <th scope="col" className="w-[28%]" />
            <th scope="col" className="py-1 font-bold text-slate">Predicted fraud</th>
            <th scope="col" className="py-1 font-bold text-slate">Predicted legit</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          <tr>
            <th scope="row" className="py-1 pr-1 text-right font-bold text-slate">Actual fraud</th>
            <td className="rounded-l-lg bg-ice px-2 py-1.5"><span className="block text-[10px] text-slate">TP</span><b>{fmtInt(cm.tp)}</b></td>
            <td className="rounded-r-lg bg-mist px-2 py-1.5"><span className="block text-[10px] text-slate">FN</span><b>{fmtInt(cm.fn)}</b></td>
          </tr>
          <tr>
            <th scope="row" className="py-1 pr-1 text-right font-bold text-slate">Actual legit</th>
            <td className="rounded-l-lg bg-amber/15 px-2 py-1.5"><span className="block text-[10px] text-slate">FP</span><b>{fmtInt(cm.fp)}</b></td>
            <td className="rounded-r-lg bg-mist px-2 py-1.5"><span className="block text-[10px] text-slate">TN</span><b>{fmtInt(cm.tn)}</b></td>
          </tr>
        </tbody>
      </table>
      <p className="mt-2 text-[12.5px] leading-snug text-slate">
        Threshold policy: {card.split.thresholdPolicy}. 95% bootstrap intervals for precision and recall
        appear in Detect’s Model comparison panel (metrics.json).
      </p>
    </section>
  );
}

function Row({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="border-t border-[#E3EDF4] py-2 first:border-t-0 first:pt-0">
      <dt className="text-[12px] font-bold uppercase tracking-wider text-slate">{k}</dt>
      <dd className="mt-0.5 text-[13.5px] leading-snug text-navy">{children}</dd>
    </div>
  );
}

function Section({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) {
  return (
    <section className={`card p-4 ${wide ? "xl:col-span-2" : ""}`}>
      <h2 className="mb-3 text-[17px] font-bold text-navy">{title}</h2>
      {children}
    </section>
  );
}

export function ModelCardView({ card }: { card: ModelCardResponse }) {
  const p = card.provenance;
  const pre = card.preprocessing;
  const s = card.split;
  const cls = card.classImbalance;
  const reasons = card.reasonsMethod;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-[17px] font-bold text-navy">Model card</h2>
        <Pill tone="soft">model_card.json</Pill>
        <span className="text-[12.5px] text-slate">seed {card.seed} · every value below is read from the exported model card</span>
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Section title="Provenance">
          <dl>
            <Row k="Dataset">{p.dataset}</Row>
            <Row k="Raw CSV">{p.rawCsv}</Row>
            <Row k="Rows">
              <span className="tabular-nums">{fmtInt(p.rawRows)}</span> raw →{" "}
              <span className="tabular-nums">{fmtInt(p.keptRows)}</span> kept ·{" "}
              <span className="tabular-nums">{fmtInt(p.fraudRows)}</span> fraud rows
            </Row>
            <Row k="Kept transaction types">{p.keptTypes.join(", ")}</Row>
            <Row k="Artifacts">
              <span className="font-mono text-[12.5px]">{p.modelArtifact}</span> ·{" "}
              <span className="font-mono text-[12.5px]">{p.scoredArtifact}</span>
            </Row>
            <Row k="Scripts">{p.scripts.join(", ")}</Row>
          </dl>
        </Section>

        <Section title="Preprocessing">
          <dl>
            <Row k="Features">{pre.features.join(", ")}</Row>
            <Row k="Core features">{pre.coreFeatures.join(", ")}</Row>
            <Row k="History features">{pre.historyFeatures.join(", ")}</Row>
            <Row k="History window">
              <span className="tabular-nums">{pre.historyWindowSteps}</span> steps ·
              strictly earlier steps only: {pre.historyStrictlyEarlierStepsOnly ? "yes" : "no"}
            </Row>
            <Row k="Excluded from main model">{pre.excludedFromMainModel.join(", ")}</Row>
            <Row k="Class imbalance handling">{pre.classImbalanceHandling}</Row>
          </dl>
        </Section>

        <Section title="Split and threshold">
          <dl>
            <Row k="Policy">{s.policy}</Row>
            <Row k="Train">
              {rangeText(s.train.steps)} · <span className="tabular-nums">{fmtInt(s.train.rows)}</span> rows ·{" "}
              <span className="tabular-nums">{fmtInt(s.train.fraud)}</span> fraud
            </Row>
            <Row k="Validation">
              {rangeText(s.validation.steps)} · <span className="tabular-nums">{fmtInt(s.validation.rows)}</span> rows ·{" "}
              <span className="tabular-nums">{fmtInt(s.validation.fraud)}</span> fraud
            </Row>
            <Row k="Test">
              {rangeText(s.test.steps)} · <span className="tabular-nums">{fmtInt(s.test.rows)}</span> rows ·{" "}
              <span className="tabular-nums">{fmtInt(s.test.fraud)}</span> fraud
            </Row>
            <Row k="Chosen threshold">
              <span className="tabular-nums">{s.threshold.toFixed(3)}</span> · {s.thresholdPolicy}
            </Row>
          </dl>
        </Section>

        <Section title="Class imbalance">
          <dl>
            <Row k="Kept fraud rate"><span className="tabular-nums">{fmtPct(cls.keptFraudRate)}</span></Row>
            <Row k="Test fraud rate"><span className="tabular-nums">{fmtPct(cls.testFraudRate)}</span></Row>
            <Row k="Test fraud rows">
              <span className="tabular-nums">{fmtInt(cls.testFraudRows)}</span> of{" "}
              <span className="tabular-nums">{fmtInt(cls.testRows)}</span> test rows
            </Row>
            <Row k="Note">{cls.note}</Row>
          </dl>
        </Section>

        <Section title="Reasons method">
          <dl>
            <Row k="Global">{reasons.global}</Row>
            <Row k="Per alert">{reasons.perAlert}</Row>
            <Row k="Caveat">{reasons.caveat}</Row>
          </dl>
        </Section>

        <Section title="Limitations">
          <ul className="list-disc space-y-1.5 pl-5 text-[13.5px] leading-snug text-navy">
            {card.limitations.map((l) => <li key={l}>{l}</li>)}
          </ul>
        </Section>
      </div>
    </div>
  );
}
