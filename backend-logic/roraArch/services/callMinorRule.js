// CS-2 / 16-6b (PS-AGE-API-907, P1): the minor-mode call rule. A 16-17 account (minor mode) may call, or be
// called by, only accounts that are its friends: the 16-6 DM rule (checkMinorDirectThread), applied in both
// directions to every other person in the call, when someone creates, joins or gets a token for a call. A
// linked parent who loosened dmsFromFollowedOnly loosens this too, exactly as for DMs. It fails closed: an
// unreadable rule or friend list denies. The answer never says why (no age, no setting is disclosed).
import { checkMinorDirectThread } from "../contracts/directMessagePolicy.js";

export async function minorCallPeersAllowed(userId, peerUserIds, { check = checkMinorDirectThread } = {}) {
  const self = Number(userId);
  if (!Number.isSafeInteger(self) || self <= 0 || !Array.isArray(peerUserIds)) return false;
  const peers = [...new Set(peerUserIds.map(Number))];
  if (peers.some((id) => !Number.isSafeInteger(id) || id <= 0)) return false;
  for (const peer of peers) {
    if (peer === self) continue;
    for (const [recipient, sender] of [[peer, self], [self, peer]]) {
      let answer;
      try { answer = await check(recipient, sender); } catch { return false; }
      if (answer?.allowed !== true) return false;
    }
  }
  return true;
}

/** The one refusal a call answers for the minor rule (and for a block found at token time). */
export const CALL_NOT_ALLOWED = Object.freeze({ error: "This call isn't available.", code: "call_not_allowed" });
