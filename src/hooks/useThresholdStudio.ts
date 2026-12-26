import { useMemo, useState } from "react";
import * as api from "../api";
import type { MetricsResponse, PRCurvePoint } from "../types";
import { useResource } from "./useResource";

export interface StudioRaw {
  metrics: MetricsResponse;
  currentThreshold: number;
}

export interface EvaluatedCurvePoint extends PRCurvePoint {
  tp: number;
  fp: number;
  fn: number;
  alerts: number;
  alertsPerDay: number;
  expectedCost: number;
  costPerDay: number;
  withinCapacity: boolean;
}

export interface ThresholdStudioData {
  modelName: string;
  currentThreshold: number;
  defaultCapacity: number;
  testDays: number;
  testRows: number;
  testFraud: number;
  testSteps: [number, number] | null;
  points: EvaluatedCurvePoint[];
  recommended: EvaluatedCurvePoint | null;
  unconstrainedMinCost: EvaluatedCurvePoint | null;
  capacityMet: boolean;
}

function resolveTestDays(metrics: MetricsResponse): number {
  const budgetDays = metrics.dataset_summary.alert_budget?.test_days;
  if (typeof budgetDays === "number" && budgetDays > 0) return budgetDays;
  const steps = metrics.dataset_summary.splits?.test?.steps;
  if (steps && steps.length >= 2) {
    const span = steps[1] - steps[0] + 1;
    if (span > 0) return span / 24;
  }
  return 1;
}

export function evaluatePRCurve(
  raw: StudioRaw,
  capacity: number,
  costRatio: number,
): ThresholdStudioData {
  const { metrics, currentThreshold } = raw;
  const testSplit = metrics.dataset_summary.splits?.test;
  const testRows = testSplit?.rows ?? 0;
  const testFraud = testSplit?.fraud ?? 0;
  const testDays = resolveTestDays(metrics);
  const testSteps: [number, number] | null =
    testSplit?.steps && testSplit.steps.length >= 2
      ? [testSplit.steps[0], testSplit.steps[1]]
      : null;

  const defaultCapacity =
    metrics.dataset_summary.alert_budget?.alerts_per_day ??
    metrics.threshold_policy?.alerts_per_day ??
    50;

  const points: EvaluatedCurvePoint[] = [];
  for (const pt of metrics.pr_curve?.points ?? []) {
    if (
      typeof pt.threshold !== "number" ||
      typeof pt.precision !== "number" ||
      typeof pt.recall !== "number"
    ) {
      continue;
    }
    const tp = pt.recall * testFraud;
    let alerts = 0;
    if (pt.precision > 0) {
      alerts = tp / pt.precision;
    } else if (pt.recall === 0) {
      alerts = 0;
    } else {
      continue;
    }
    const fp = Math.max(0, alerts - tp);
    const fn = Math.max(0, testFraud - tp);
    const alertsPerDay = alerts / testDays;
    const expectedCost = costRatio * fn + fp;
    const costPerDay = expectedCost / testDays;

    points.push({
      threshold: pt.threshold,
      precision: pt.precision,
      recall: pt.recall,
      tp,
      fp,
      fn,
      alerts,
      alertsPerDay,
      expectedCost,
      costPerDay,
      withinCapacity: alertsPerDay <= capacity,
    });
  }

  const withinCap = points.filter((p) => p.withinCapacity);
  const capacityMet = withinCap.length > 0;

  const pickMinCost = (list: EvaluatedCurvePoint[]): EvaluatedCurvePoint | null => {
    if (list.length === 0) return null;
    return list.reduce((best, p) => {
      if (p.expectedCost < best.expectedCost) return p;
      if (p.expectedCost === best.expectedCost && p.alertsPerDay < best.alertsPerDay) return p;
      return best;
    });
  };

  const pickLowestAlerts = (list: EvaluatedCurvePoint[]): EvaluatedCurvePoint | null => {
    if (list.length === 0) return null;
    return list.reduce((best, p) => (p.alertsPerDay < best.alertsPerDay ? p : best));
  };

  const recommended = capacityMet
    ? pickMinCost(withinCap)
    : pickLowestAlerts(points);
  const unconstrainedMinCost = pickMinCost(points);

  return {
    modelName: metrics.pr_curve?.model ?? "baseline",
    currentThreshold,
    defaultCapacity,
    testDays,
    testRows,
    testFraud,
    testSteps,
    points,
    recommended,
    unconstrainedMinCost,
    capacityMet,
  };
}

export function useThresholdStudio(tick: number) {
  const { state, reload } = useResource<StudioRaw>(
    () =>
      Promise.all([api.getMetrics(), api.getThreshold()]).then(
        ([metrics, currentThreshold]) => ({ metrics, currentThreshold }),
      ),
    [tick],
  );

  const [capacityInput, setCapacityInput] = useState<number | null>(null);
  const [costRatio, setCostRatio] = useState<number>(10);

  const defaultCapacity =
    state.status === "ready"
      ? (state.data.metrics.dataset_summary.alert_budget?.alerts_per_day ??
        state.data.metrics.threshold_policy?.alerts_per_day ??
        50)
      : 50;

  const capacity = capacityInput ?? defaultCapacity;

  const data = useMemo(
    () =>
      state.status === "ready"
        ? evaluatePRCurve(state.data, capacity, costRatio)
        : null,
    [state, capacity, costRatio],
  );

  return {
    state,
    data,
    reload,
    capacity,
    setCapacity: setCapacityInput,
    costRatio,
    setCostRatio,
  };
}
