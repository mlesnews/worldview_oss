"use client";

import { useWorldViewStore } from "@/stores/worldview-store";
import { usePinnedLayer } from "./usePinnedLayer";

const select = (s: ReturnType<typeof useWorldViewStore.getState>) => s.syphonEvents;

export function useSyphonIntel(enabled: boolean) {
  const publish = useWorldViewStore((s) => s.setSyphonEvents);
  return usePinnedLayer(enabled, "/api/kintsugi/syphon", 300_000, select, publish);
}
