let seed = 42;
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
export const CUTOFF = 520; // fraud labels are confirmed only up to this step
export interface Row { id: string; step: number; type: "TRANSFER" | "CASH_OUT"; amount: number; riskScore: number; label: boolean | null }
export const rows: Row[] = Array.from({ length: 42 }, (_, i) => {
  const step = 18 + Math.floor(rnd() * 720), riskScore = Math.round((0.5 + rnd() * 0.49) * 100) / 100;
  return { id: `TX-${1040 + i}`, step, type: pick(["TRANSFER", "CASH_OUT"] as const), amount: Math.round(Math.exp(8.6 + rnd() * 3.4)), riskScore, label: step <= CUTOFF ? rnd() < (riskScore - 0.48) * 1.8 : null };
});
export const seedReviews: Record<string, { outcome: "Suspicious" | "Likely legitimate" | "Needs review"; note: string }> = {};
rows.filter((r) => r.label !== null && r.riskScore >= 0.7).slice(0, 10).forEach((r, i) => {
  seedReviews[r.id] = { outcome: r.label ? "Suspicious" : i % 4 === 0 ? "Needs review" : "Likely legitimate", note: r.label ? "Pass-through pattern matches reason codes." : "Customer activity looks consistent." };
});
const ln = (m: number, sd: number) => { const u = rnd(), v = rnd(); return Math.exp(m + sd * Math.sqrt(-2 * Math.log(u + 1e-9)) * Math.cos(2 * Math.PI * v)); };
const gen = (f: (step: number) => number, n: number) => Array.from({ length: n }, () => { const step = 1 + Math.floor(rnd() * 744); return { step, v: f(step) }; });
// behaviour shifts around step 420 (injected, labelled synthetic)
export const series = {
  amount: { unit: "amount", pts: gen((s) => ln(s < 420 ? 9.4 : 9.85, 0.95), 700) },
  frequency: { unit: "tx per account per day", pts: gen((s) => Math.floor(-Math.log(rnd() + 1e-9) * (s < 420 ? 2.0 : 2.4)), 700) },
  alertRate: { unit: "alert rate %", pts: gen((s) => (s < 420 ? 0.9 : 1.3) + (rnd() - 0.5) * 0.5, 240) },
};
