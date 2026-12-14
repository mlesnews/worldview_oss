import { hasText, nonnegative, pinnedPoints, utcInstant } from "../evidence";

export const dynamic = "force-dynamic";

// A token symbol alone carries no geographic evidence.
export function GET() {
  return pinnedPoints("confidence", (r) =>
    hasText(r.region) && nonnegative(r.confidence) && r.confidence <= 100 &&
    typeof r.sentiment === "number" && Math.abs(r.sentiment) <= 1 &&
    nonnegative(r.signalCount) && Number.isSafeInteger(r.signalCount) &&
    utcInstant(r.timestamp) <= utcInstant(r.observedAt));
}
