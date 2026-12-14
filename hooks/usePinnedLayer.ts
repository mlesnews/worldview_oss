"use client";

import { useEffect, useState } from "react";
import { useWorldViewStore } from "@/stores/worldview-store";

type Store = ReturnType<typeof useWorldViewStore.getState>;
const empty: never[] = [];

// Route validation is authoritative. Recheck expiry locally while the view is open.
function deadline(row: unknown, now: number) {
  if (!row || typeof row !== "object") return NaN;
  const r = row as Record<string, unknown>;
  if (r.locationBasis !== "source-reported" ||
      typeof r.sourceUrl !== "string" || !r.sourceUrl.startsWith("https://") ||
      typeof r.latitude !== "number" || !(Math.abs(r.latitude) <= 90) ||
      typeof r.longitude !== "number" || !(Math.abs(r.longitude) <= 180) ||
      typeof r.observedAt !== "string" || !(Date.parse(r.observedAt) <= now) ||
      typeof r.expiresAt !== "string") return NaN;
  return Math.min(Date.parse(r.expiresAt),
    typeof r.endDate === "string" ? Date.parse(r.endDate) : Infinity);
}

// One hook instance owns each mounted Cesium layer. Its store array also
// drives the sidebar and data feed, so all three lose expired points together.
export function usePinnedLayer<T>(
  enabled: boolean,
  path: string,
  period: number,
  select: (store: Store) => T[],
  publish: (rows: T[]) => void,
) {
  const items = useWorldViewStore(select);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const current = () => select(useWorldViewStore.getState());
    const clear = () => {
      if (current().length) publish([]);
    };
    clear();
    if (!enabled) return;

    let disposed = false;
    let request: AbortController | undefined;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    const retain = (rows: T[]) => {
      if (disposed) return;
      clearTimeout(expiry);
      const now = Date.now();
      let next = Infinity;
      const valid = rows.filter((row) => {
        const until = deadline(row, now);
        if (!(until > now)) return false;
        next = Math.min(next, until);
        return true;
      });
      if (!valid.length) {
        clear();
        return;
      }
      if (rows !== current() || valid.length !== rows.length) publish(valid);
      expiry = setTimeout(prune, Math.min(period, Math.max(0, next - Date.now())));
    };
    function prune() { retain(current()); }

    async function refresh() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      setLoading(true);
      const timeout = setTimeout(() => {
        if (!disposed && request === controller) {
          controller.abort();
          retain([]);
          setLoading(false);
        }
      }, 15000);
      controller.signal.addEventListener("abort", () => clearTimeout(timeout), { once: true });
      try {
        const response = await fetch(path, { signal: controller.signal, cache: "no-store" });
        const evidence = response.headers.get("X-Lumina-Evidence");
        const rows = response.ok && (evidence === "pinned" || evidence === "partial")
          ? await response.json() : [];
        if (!controller.signal.aborted) retain(Array.isArray(rows) ? rows : []);
      } catch {
        if (!controller.signal.aborted) retain([]);
      } finally {
        clearTimeout(timeout);
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void refresh();
    const poll = setInterval(refresh, period);
    document.addEventListener("visibilitychange", prune);
    return () => {
      disposed = true;
      request?.abort();
      clearInterval(poll);
      clearTimeout(expiry);
      document.removeEventListener("visibilitychange", prune);
      clear();
    };
  }, [enabled, path, period, select, publish]);

  return { items: enabled ? items : empty, loading: enabled && loading };
}
