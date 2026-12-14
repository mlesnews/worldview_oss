import { NextResponse } from "next/server";
import { readFile, writeFile, mkdir } from "fs/promises";
import { dirname, isAbsolute } from "path";
import { createHash } from "node:crypto";
import { hasText, sourceLink, unknownPoints } from "../evidence";

export const dynamic = "force-dynamic";
import type { CustomLayer } from "@/types";

const DATA_FILE = "/home/mlesn/my_projects/worldview/data/custom-layers.json";

async function loadLayers(): Promise<CustomLayer[]> {
  try {
    const raw = await readFile(DATA_FILE, "utf-8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

async function saveLayers(layers: CustomLayer[]): Promise<void> {
  await mkdir(dirname(DATA_FILE), { recursive: true });
  await writeFile(DATA_FILE, JSON.stringify(layers, null, 2));
}

function validPoint(r: CustomLayer) {
  return r && hasText(r.name) && Number.isFinite(r.latitude) && Math.abs(r.latitude) <= 90 &&
    Number.isFinite(r.longitude) && Math.abs(r.longitude) <= 180;
}

// A historical layer is read-only and physically separate from manual annotations.
// A wrong or missing pin must never silently show a different layer.
export async function GET() {
  const path = process.env.WORLDVIEW_HISTORY_FILE;
  const pin = process.env.WORLDVIEW_HISTORY_SHA256;
  const headers = { "Cache-Control": "no-store" };
  try {
    if (path || pin) {
      if (!path || !isAbsolute(path) || /^[/\\]{2}/.test(path) || !pin ||
          !/^[0-9a-f]{64}$/i.test(pin)) return unknownPoints();
      const bytes = await readFile(path);
      if (createHash("sha256").update(bytes).digest("hex") !== pin.toLowerCase()) return unknownPoints();
      const rows: CustomLayer[] = JSON.parse(bytes.toString("utf8"));
      if (!Array.isArray(rows) || !rows.length ||
          !rows.every(r => validPoint(r) && hasText(r.id) && r.id.startsWith("lumina-history-") &&
            r.name.startsWith("Historical place reference") &&
            r.metadata?.basis === "city reference only" && sourceLink(r.metadata.coordinateSource) &&
            sourceLink(r.metadata.eventSource))) return unknownPoints();
      return NextResponse.json(rows, { headers: { ...headers, "X-Lumina-Evidence": "historical" } });
    }
    const rows = await loadLayers();
    return NextResponse.json(rows.filter(r => validPoint(r) &&
      r.metadata?.basis === "manual annotation").map(r => ({...r, name: "Annotation · " + r.name})),
      { headers: { ...headers, "X-Lumina-Evidence": "annotation" } });
  } catch {
    return unknownPoints();
  }
}

export async function POST(request: Request) {
  if (process.env.WORLDVIEW_HISTORY_FILE || process.env.WORLDVIEW_HISTORY_SHA256)
    return NextResponse.json({ error: "Read-only history" }, { status: 409 });
  try {
    const body = await request.json();
    if (!validPoint(body)) return NextResponse.json({ error: "Supply a name and coordinates" }, { status: 400 });
    const layers = await loadLayers();

    const newLayer: CustomLayer = {
      id: `cl-${Date.now()}`,
      name: body.name,
      latitude: body.latitude,
      longitude: body.longitude,
      description: body.description,
      color: body.color,
      icon: body.icon,
      metadata: { ...body.metadata, basis: "manual annotation" },
    };

    layers.push(newLayer);
    await saveLayers(layers);
    return NextResponse.json(newLayer, { status: 201 });
  } catch (error) {
    console.error("Custom layers write error:", error);
    return NextResponse.json({ error: "Failed to save" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (process.env.WORLDVIEW_HISTORY_FILE || process.env.WORLDVIEW_HISTORY_SHA256)
    return NextResponse.json({ error: "Read-only history" }, { status: 409 });
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing id param" }, { status: 400 });
    }

    const layers = await loadLayers();
    const filtered = layers.filter((l) => l.id !== id);
    await saveLayers(filtered);
    return NextResponse.json({ deleted: id });
  } catch (error) {
    console.error("Custom layers delete error:", error);
    return NextResponse.json({ error: "Failed to delete" }, { status: 500 });
  }
}
