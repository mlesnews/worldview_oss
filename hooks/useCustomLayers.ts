"use client";

import { useState, useEffect } from "react";
import type { CustomLayer } from "@/types";
import { useWorldViewStore } from "@/stores/worldview-store";

export function useCustomLayers(enabled: boolean) {
  const items = useWorldViewStore((s) => s.customLayerItems);
  const [loading, setLoading] = useState(false);
  const publish = useWorldViewStore((s) => s.setCustomLayerItems);
  useEffect(() => {
    if (!enabled) return;
    let current: AbortController | undefined;
    const refresh = async () => {
      current?.abort();
      current = new AbortController();
      const {signal} = current;
      setLoading(true);
      let rows: CustomLayer[] = [];
      try {
        const res = await fetch("/api/kintsugi/custom-layers", {signal, cache:"no-store"});
        const evidence = res.headers.get("X-Lumina-Evidence");
        if (res.ok && (evidence === "annotation" || evidence === "historical")) {
          const result = await res.json();
          if (Array.isArray(result)) rows = result;
        }
      } catch {
        // Loss of the source clears all points from this layer.
      } finally {
        if (!signal.aborted) {
          publish(rows);
          setLoading(false);
        }
      }
    };
    void refresh();
    const timer = setInterval(refresh,300_000);
    return () => { current?.abort(); clearInterval(timer); publish([]); };
  }, [enabled, publish]);
  return { items:enabled ? items : [], loading:enabled && loading };
}
