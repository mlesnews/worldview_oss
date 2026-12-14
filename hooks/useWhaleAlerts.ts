"use client";

import { useWorldViewStore } from "@/stores/worldview-store";
import { usePinnedLayer } from "./usePinnedLayer";

const select = (s: ReturnType<typeof useWorldViewStore.getState>) => s.whaleAlerts;

export function useWhaleAlerts(enabled: boolean) {
  const publish = useWorldViewStore((s) => s.setWhaleAlerts);
  return usePinnedLayer(enabled, "/api/kintsugi/whale-alerts", 60_000, select, publish);
}
