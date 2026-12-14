"use client";

import { useWorldViewStore } from "@/stores/worldview-store";
import { usePinnedLayer } from "./usePinnedLayer";

const select = (s: ReturnType<typeof useWorldViewStore.getState>) => s.polymarketPredictions;

export function usePolymarket(enabled: boolean) {
  const publish = useWorldViewStore((s) => s.setPolymarketPredictions);
  return usePinnedLayer(enabled, "/api/kintsugi/polymarket", 120_000, select, publish);
}
