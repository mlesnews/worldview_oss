import { hasText, nonnegative, pinnedPoints } from "../evidence";

export const dynamic = "force-dynamic";

// A regional demand reading cannot establish plant capacity or coordinates.
const types = new Set(["solar", "wind", "nuclear", "hydro", "gas", "coal", "grid"]);
export function GET() {
  return pinnedPoints("energy-grid", (r) =>
    hasText(r.name) && hasText(r.region) && hasText(r.type) && types.has(r.type) &&
    nonnegative(r.capacityMw) &&
    (r.currentOutputMw === undefined || nonnegative(r.currentOutputMw)));
}
