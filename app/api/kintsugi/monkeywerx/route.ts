import { unknownPoints } from "../evidence";

export const dynamic = "force-dynamic";

// Channel commentary carries no verified position. In particular, neither
// transcript matches nor the legacy bridge's hash-derived rows are observations.
export function GET() {
  return unknownPoints();
}
