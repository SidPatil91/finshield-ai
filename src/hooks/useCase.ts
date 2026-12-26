import * as api from "../api";
import type { Alert, CaseDetail, GraphCase, Outcome } from "../types";
import { useData } from "./useData";

export function useCase(id: string, tick: number): CaseDetail | null {
  return useData<CaseDetail>(() => api.getCase(id), [id, tick]);
}

export function useGraphCase(id: string): GraphCase | null {
  return useData<GraphCase | null>(
    () => api.getGraph().then((g) => g.cases.find((c) => c.alertId === id) ?? null),
    [id],
  );
}

export interface SimilarCase {
  id: string;
  step: number;
  type: Alert["type"];
  amount: number;
  riskScore: number;
  band: Alert["band"];
  review?: { outcome: Outcome; note: string };
}

// Nearest earlier alerts: same transaction type, ranked by relative amount and hour (step) closeness.
export function useSimilarCases(id: string, alert: Alert | null, tick: number): SimilarCase[] | null {
  return useData<SimilarCase[] | null>(() => {
    if (!alert) return Promise.resolve(null);
    const { step, type, amount } = alert;
    return api.getAlerts().then(async (alerts) => {
      const nearest = alerts
        .filter((a) => a.id !== id && a.step < step && a.type === type)
        .map((a) => ({
          a,
          distance: Math.abs(a.amount - amount) / Math.max(amount, 1) + Math.abs(step - a.step) / 24,
        }))
        .sort((x, y) => x.distance - y.distance || y.a.step - x.a.step)
        .slice(0, 4);
      const details = await Promise.all(nearest.map(({ a }) => api.getCase(a.id)));
      return details.map((d) => ({
        id: d.alert.id,
        step: d.alert.step,
        type: d.alert.type,
        amount: d.alert.amount,
        riskScore: d.alert.riskScore,
        band: d.alert.band,
        review: d.review,
      }));
    });
  }, [id, alert?.step, alert?.type, alert?.amount, tick]);
}
