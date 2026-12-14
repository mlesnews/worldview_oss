import { hasText, pinnedPoints } from "../evidence";

export const dynamic = "force-dynamic";

// Network block counts alone give no evidence of a physical mining site.
export function GET() {
  return pinnedPoints("crypto-mining", (r) =>
    [r.name, r.hashrate, r.algorithm].every(hasText) &&
    (r.energySource === undefined || hasText(r.energySource)) &&
    (r.operator === undefined || hasText(r.operator)));
}
