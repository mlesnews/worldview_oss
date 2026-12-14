"use client";

import { useWorldViewStore } from "@/stores/worldview-store";
import { usePinnedLayer } from "./usePinnedLayer";

const select = (s: ReturnType<typeof useWorldViewStore.getState>) => s.cryptoMiningNodes;

export function useCryptoMining(enabled: boolean) {
  const publish = useWorldViewStore((s) => s.setCryptoMiningNodes);
  return usePinnedLayer(enabled, "/api/kintsugi/crypto-mining", 600_000, select, publish);
}
