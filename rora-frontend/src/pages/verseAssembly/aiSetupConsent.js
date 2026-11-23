// Release 2.2.19z (owner, 23 Nov; App Store guideline 5.1.2(i)): before the first Assemble, Create Verse asks once
// whether the description may go to Claude. "Build my Verse" is remembered for that account on this device; "Not now"
// remembers nothing. Nothing goes to the server: the answer lives only here.
//
// The list holds account ids (no names), newest last, at most MAX_ACCOUNTS. Storage that cannot be read or written
// (private browsing, a full quota) falls back to this page's memory, so a person who said yes is not asked
// again on a retry in the same session.

// The sheet's words (VerseGenerateFlow.jsx AIConsentSheet): the owner's final copy of 23 Nov (#2666, "in user friendly
// terms"), checked against Privacy Policy r18 p8 and the code. Three phrases changed, each because the draft wasn't
// exactly true:
// - "Only what you write here is shared" -> "what you describe here": the Verse's name and address are written here
//   too, and they are not sent. Only the description goes to Claude (backend planner.mjs describeUserBrief; the
//   Anthropic request carries Rora's instructions and that text, no user id), plus Claude's own reading of it.
// - "Your name, messages and photos stay with Rora" -> "aren't shared with Claude": they never go to Claude, but photos
//   and media are also checked by other services Rora uses (r18 p8: Arachnid Shield, Google Cloud Vision, Cloudflare),
//   so "stay with Rora" said more than is true.
// - "the features" -> "the blocks": Claude picks the kind of Verse, its layout, its look and its starting blocks, and
//   "blocks" is the word the builder shows ("Your starting blocks"); it names no "features".
// Training: r18 p8 "Anthropic doesn't use this to train its models".
export const AI_CONSENT_COPY = Object.freeze({
  title: "Your Verse is built with AI",
  paragraphs: Object.freeze([
    "To build your Verse, Rora uses Claude, an AI tool from the company Anthropic. Claude reads what you describe and picks the pieces that bring your idea to life, like the look, the layout and the blocks.",
    "Only what you describe here is shared. Your name, messages and photos aren’t shared with Claude, and Anthropic doesn’t use your words to train its AI.",
  ]),
  about: "About AI setup",
  continue: "Build my Verse",
  notNow: "Not now",
});

export const AI_SETUP_CONSENT_KEY = "rora.aiSetupConsent.v1";
const ACCOUNT_KEY = /^[A-Za-z0-9_-]{1,128}$/;
const MAX_ACCOUNTS = 16;
const remembered = new Set();
const localStore = () => globalThis.localStorage;

function accountKey(account) {
  const key = account == null ? "" : String(account);
  return ACCOUNT_KEY.test(key) ? key : "";
}

function readList(storage) {
  try {
    const parsed = JSON.parse(storage()?.getItem(AI_SETUP_CONSENT_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter((entry) => typeof entry === "string" && ACCOUNT_KEY.test(entry)) : [];
  } catch {
    return [];
  }
}

/** Has this account said yes ("Build my Verse") on this device? */
export function hasAiSetupConsent(account, { storage = localStore } = {}) {
  const key = accountKey(account);
  if (!key) return false;
  return remembered.has(key) || readList(storage).includes(key);
}

/** "Build my Verse": remember it for this account on this device. Returns whether it reached storage. */
export function rememberAiSetupConsent(account, { storage = localStore } = {}) {
  const key = accountKey(account);
  if (!key) return false;
  remembered.add(key);
  try {
    const list = readList(storage).filter((entry) => entry !== key);
    list.push(key);
    storage()?.setItem(AI_SETUP_CONSENT_KEY, JSON.stringify(list.slice(-MAX_ACCOUNTS)));
    return true;
  } catch {
    return false;
  }
}

/** Tests only: forget the in-memory answers. */
export function resetAiSetupConsentMemory() {
  remembered.clear();
}
