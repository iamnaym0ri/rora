// CS-2 / 16-6b (PS-AGE-API-907, P1): the minor-mode call rule, on the same follow rule as direct messages
// (PS-SAFE-API-014 v2, owner decision 31 Oct 2026). A 16-17 account (minor mode) may call, or be called by, only
// accounts it follows: checkMinorFollowRule, both directions, against every other person in the call, when
// someone creates, joins or gets a token for a call. In a Verse call a party is a persona (the teen's persona
// follows the other persona); in a Main call an account (Main has no follow; the friend connection stands in).
// A linked parent who loosened dmsFromFollowedOnly loosens this too, exactly as for DMs. Blocks are checked
// separately and always win. It fails closed: an unreadable rule, persona or friend list denies. The answer
// never says why (no age, no setting is disclosed).
import { cachedMinorModeFor, checkMinorFollowRule } from "../contracts/directMessagePolicy.js";

const accountOf = (party) => Number(party !== null && typeof party === "object" ? party.userId : party);
const valid = (id) => Number.isSafeInteger(id) && id > 0;

/**
 * May `self` share a call with every one of `peers`? Parties are account ids (scope 'main') or Verse persona
 * parties { userId, ref: persona row } (scope 'verse'). Another persona of the caller's own account is skipped.
 */
export async function minorCallPeersAllowed(self, peers, { scope = "main", rule = checkMinorFollowRule, rulesFor = cachedMinorModeFor() } = {}) {
  if (!valid(accountOf(self)) || !Array.isArray(peers)) return false;
  if (peers.some((peer) => !valid(accountOf(peer)))) return false;
  const seen = new Set();
  for (const peer of peers) {
    if (accountOf(peer) === accountOf(self)) continue;
    const key = scope === "verse" ? `p:${peer?.ref?.id}` : `u:${accountOf(peer)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    let answer;
    try { answer = await rule(self, peer, { scope, rulesFor }); } catch { return false; }
    if (answer?.allowed !== true) return false;
  }
  return true;
}

/** The one refusal a call answers for the minor rule (and for a block found at token time). */
export const CALL_NOT_ALLOWED = Object.freeze({ error: "This call isn't available.", code: "call_not_allowed" });
