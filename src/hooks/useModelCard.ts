import * as api from "../api";
import type { ModelCardResponse } from "../types";
import { useResource } from "./useResource";

export function useModelCard() {
  const { state, reload } = useResource<ModelCardResponse>(() => api.getModelCard(), []);
  return { state, reload };
}
