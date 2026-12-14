import { hasText, nonnegative, pinnedPoints, utcInstant } from "../evidence";

export const dynamic = "force-dynamic";

// An exchange name or transaction hash cannot locate a transfer.
export function GET() {
  return pinnedPoints("whale-alerts", (r) =>
    [r.blockchain, r.symbol, r.from, r.to, r.transactionHash].every(hasText) &&
    nonnegative(r.amount) && nonnegative(r.amountUsd) &&
    utcInstant(r.timestamp) <= utcInstant(r.observedAt));
}
