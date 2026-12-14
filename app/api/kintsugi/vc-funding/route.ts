import { hasText, nonnegative, pinnedPoints, utcInstant } from "../evidence";

export const dynamic = "force-dynamic";

// Legacy funding rows mix unsourced examples and fallback city coordinates.
export function GET() {
  return pinnedPoints("vc-funding", (r) =>
    [r.company, r.round, r.investors, r.sector].every(hasText) &&
    nonnegative(r.amountUsd) && hasText(r.date) &&
    utcInstant(r.date + "T00:00:00Z") <= utcInstant(r.observedAt));
}
