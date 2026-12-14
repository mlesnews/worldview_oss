"use client";

import { useWorldViewStore } from "@/stores/worldview-store";
import { usePinnedLayer } from "./usePinnedLayer";

const select = (s: ReturnType<typeof useWorldViewStore.getState>) => s.vcFundingEvents;

export function useVcFunding(enabled: boolean) {
  const publish = useWorldViewStore((s) => s.setVcFundingEvents);
  return usePinnedLayer(enabled, "/api/kintsugi/vc-funding", 600_000, select, publish);
}
