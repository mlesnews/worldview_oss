import { hasText, nonnegative, pinnedPoints } from "../evidence";

export const dynamic = "force-dynamic";

// Filing times, category labels and item counts cannot locate or score an event.
export function GET() {
  return pinnedPoints("syphon", (r) =>
    hasText(r.title) && hasText(r.summary) && hasText(r.category) && hasText(r.source) &&
    r.url === r.sourceUrl && r.timestamp === r.observedAt &&
    r.severityBasis === "source-reported" && nonnegative(r.severity) && r.severity <= 10);
}
