import { confirmRora } from '../../platform/confirmRora.js';

// Refinement list 01 (owner, 21 Nov 2026): every Verse a person joins themselves says the same thing, wherever the
// Join was. A name that already ends in "Verse" ("Aesthetic Verse") is not given a second one.
export function verseJoinedText(name) {
  const bare = String(name || '').replace(/\s+verse$/i, '').trim();
  return bare ? `You have joined the ${bare} Verse` : 'You have joined the Verse';
}

export function confirmVerseJoined(name) {
  return confirmRora(verseJoinedText(name), { celebrate: true });
}

// `POST /verses/join/:token` answers an existing member as it answers a new one, except that the membership's
// `joined_at` is the old one (a new membership is stamped at the join). Older than this is a member already.
const INVITE_FRESH_MS = 10 * 60 * 1000;
export function inviteJoinWasNew(data, now = Date.now()) {
  if (data?.alreadyJoined === true || data?.alreadyMember === true) return false;
  const at = Date.parse(String(data?.membership?.joined_at || ''));
  return !Number.isFinite(at) || now - at < INVITE_FRESH_MS;
}
