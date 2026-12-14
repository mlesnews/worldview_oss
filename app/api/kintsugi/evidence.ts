import { createHash } from "node:crypto";
import { lstat, readFile } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { NextResponse } from "next/server";

type Row = Record<string, unknown>;

function reply(rows: Row[], state: "unknown" | "partial" | "pinned") {
  return NextResponse.json(rows, {
    headers: { "Cache-Control": "no-store", "X-Lumina-Evidence": state },
  });
}

export function unknownPoints() {
  return reply([], "unknown");
}

export function hasText(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "" &&
    !/^(unknown|n\/a|\?|mock|synthetic|simulated|placeholder)$/i.test(value.trim());
}

export function nonnegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function sourceLink(value: unknown): value is string {
  if (!hasText(value) || !/^https:\/\/[^/\s]+/i.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function utcInstant(value: unknown): number {
  if (typeof value !== "string" ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)) return NaN;
  const t = Date.parse(value);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 19) === value.slice(0, 19)
    ? t : NaN;
}

function admissible(row: Row, now: number) {
  return hasText(row.id) && sourceLink(row.sourceUrl) &&
    row.locationBasis === "source-reported" &&
    typeof row.latitude === "number" && Math.abs(row.latitude) <= 90 &&
    typeof row.longitude === "number" && Math.abs(row.longitude) <= 180 &&
    utcInstant(row.observedAt) <= now && now < utcInstant(row.expiresAt) &&
    !Object.entries(row).some(([key, value]) =>
      /^(is)?(mock|demo|synthetic|simulated|randomized|estimated|jittered|placeholder)$/i.test(key)
      && value !== false) &&
    row.verified !== false;
}

// Only the operator can pin a reviewed export. Never trust a request body,
// mutable bridge, category centroid, headquarters or vendor demo as a position.
// The digest establishes identity of the reviewed bytes, not factual accuracy.
export async function pinnedPoints(layer: string, accept: (row: Row) => boolean) {
  const key = "WORLDVIEW_" + layer.toUpperCase().replaceAll("-", "_");
  const path = process.env[key + "_FILE"];
  const pin = process.env[key + "_SHA256"];
  if (!path || !isAbsolute(path) || /^[/\\]{2}/.test(path) ||
      (process.platform === "win32" && !/^[a-z]:[/\\]/i.test(path)) ||
      !pin || !/^[0-9a-f]{64}$/i.test(pin)) return unknownPoints();
  try {
    const file = await lstat(path);
    if (!file.isFile() || file.size > 16 * 1024 * 1024) return unknownPoints();
    const bytes = await readFile(path);
    if (createHash("sha256").update(bytes).digest("hex") !== pin.toLowerCase()) return unknownPoints();
    const input: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (!Array.isArray(input)) return unknownPoints();
    const now = Date.now();
    const rows: Row[] = [];
    const ids = new Set<string>();
    for (const row of input) {
      if (!row || typeof row !== "object" || Array.isArray(row)) continue;
      if (hasText(row.id)) {
        if (ids.has(row.id)) return unknownPoints();
        ids.add(row.id);
      }
      if (admissible(row, now) && accept(row)) rows.push(row);
    }
    if (rows.length === 0) return unknownPoints();
    return reply(rows, rows.length === input.length ? "pinned" : "partial");
  } catch {
    return unknownPoints();
  }
}
