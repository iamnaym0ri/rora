// Emit a privileged invalidation from a mutation path — the small module.
//
// `privStreamRouter.js` exports `notifyPrivilegedChange` too, and re-exports
// this one. The router imports the whole privileged surface (session lookup,
// the run ledger), which is the right dependency for a portal handler and the
// wrong one for a product path: the account-creation service should be able to
// say "someone signed up" without pulling the privilege stack into its import
// graph. This file depends on the bus and the contract, nothing else.
//
// Failure is swallowed on purpose: a notification that could not be delivered
// must never fail the mutation that succeeded.

import { logger } from "../../shared/logger.js";
import { emit } from "./privStreamBus.js";
import { PRIV_FRAME } from "./privStreamContract.js";

export function notifyPrivilegedChange(topic, data = null) {
  try {
    emit({ topic, event: PRIV_FRAME.INVALIDATE, data: { source: "mutation", ...(data || {}) } });
  } catch (err) {
    logger.warn({ err, context: "privStreamNotify" }, "Privileged change notification failed");
  }
}
