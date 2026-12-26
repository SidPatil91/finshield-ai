import * as api from "../api";
import type { CaseDetail } from "../types";
import { useData } from "./useData";

export function useCase(id: string, tick: number): CaseDetail | null {
  return useData<CaseDetail>(() => api.getCase(id), [id, tick]);
}
