import { hasText, nonnegative, pinnedPoints, sourceLink, utcInstant } from "../evidence";

export const dynamic = "force-dynamic";

// Market category and trading venue are not observations of event location.
export function GET() {
  return pinnedPoints("polymarket", (r) =>
    hasText(r.question) && hasText(r.category) && sourceLink(r.url) &&
    nonnegative(r.probability) && r.probability <= 1 && nonnegative(r.volume) &&
    utcInstant(r.endDate) > Date.now());
}
