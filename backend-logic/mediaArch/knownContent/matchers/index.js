// The matcher registry: every known-content matcher Rora has, in order. A new
// provider is added here and nowhere else; the stage reads only this list.
// Round 2.2.6 S-02: PhotoDNA is a real matcher when its three variables are set and is absent from `enabled`
// (Arachnid works alone) when none is; /health shows its state either way.
import { assertMatcher } from "../contract.js";
import { createArachnidShieldMatcher } from "./arachnidShield.js";
import { createPhotoDnaMatcher } from "./photoDna.js";

export function createMatcherRegistry({ env = process.env, fetchImpl, sleepImpl, photoDna = {} } = {}) {
  const all = [
    createArachnidShieldMatcher({ env, ...(fetchImpl ? { fetchImpl } : {}), ...(sleepImpl ? { sleepImpl } : {}) }),
    createPhotoDnaMatcher({ env, ...(fetchImpl ? { fetchImpl } : {}), ...(sleepImpl ? { sleepImpl } : {}), ...photoDna }),
  ].map(assertMatcher);
  return Object.freeze({
    all: Object.freeze(all),
    enabled: Object.freeze(all.filter((m) => m.enabled)),
    describe: () => all.map((m) => (typeof m.describe === "function" ? m.describe() : { provider: m.id, enabled: m.enabled })),
  });
}
