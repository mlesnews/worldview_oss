"use client";

import { useWorldViewStore } from "@/stores/worldview-store";
import { usePinnedLayer } from "./usePinnedLayer";

const select = (s: ReturnType<typeof useWorldViewStore.getState>) => s.luminaConfidencePoints;

export function useLuminaConfidence(enabled: boolean) {
  const publish = useWorldViewStore((s) => s.setLuminaConfidencePoints);
  return usePinnedLayer(enabled, "/api/kintsugi/confidence", 300_000, select, publish);
}
