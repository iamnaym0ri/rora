// The matcher registry: every known-content matcher Rora has, in order. A new
// provider is added here and nowhere else; the stage reads only this list.
import { assertMatcher } from "../contract.js";
import { createArachnidShieldMatcher } from "./arachnidShield.js";
import { createPhotoDnaMatcher } from "./photoDna.js";

export function createMatcherRegistry({ env = process.env, fetchImpl, sleepImpl } = {}) {
  const all = [
    createArachnidShieldMatcher({ env, ...(fetchImpl ? { fetchImpl } : {}), ...(sleepImpl ? { sleepImpl } : {}) }),
    createPhotoDnaMatcher({ env }),
  ].map(assertMatcher);
  return Object.freeze({
    all: Object.freeze(all),
    enabled: Object.freeze(all.filter((m) => m.enabled)),
    describe: () => all.map((m) => ({ provider: m.id, enabled: m.enabled, ...(m.slotState ? { slot: m.slotState } : {}) })),
  });
}
