"use client";

import { useEffect } from "react";
import { useWorldViewStore } from "@/stores/worldview-store";
import type { MonkeyWerxSitrep } from "@/types";

const noLocations: MonkeyWerxSitrep[] = [];

// Commentary has no verified positions. Never request or retain legacy rows.
export function useMonkeyWerx(enabled: boolean) {
  const rows = useWorldViewStore((s) => s.monkeyWerxSitreps);
  const publish = useWorldViewStore((s) => s.setMonkeyWerxSitreps);
  useEffect(() => {
    const clear = () => {
      if (useWorldViewStore.getState().monkeyWerxSitreps.length) publish([]);
    };
    clear();
    return clear;
  }, [enabled, rows, publish]);
  return { items: noLocations, loading: false };
}
