"use client";

import { useWorldViewStore } from "@/stores/worldview-store";
import { usePinnedLayer } from "./usePinnedLayer";

const select = (s: ReturnType<typeof useWorldViewStore.getState>) => s.energyGridNodes;

export function useEnergyGrid(enabled: boolean) {
  const publish = useWorldViewStore((s) => s.setEnergyGridNodes);
  return usePinnedLayer(enabled, "/api/kintsugi/energy-grid", 600_000, select, publish);
}
