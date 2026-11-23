// Release 2.2.19z (owner, 23 Nov; App Store guideline 5.1.2(i)): before the first Assemble, Create Verse asks once
// whether the description may go to Claude. "Continue" is remembered for that account on this device; "Not now"
// remembers nothing. Nothing goes to the server: the answer lives only here.
//
// The list holds account ids (no names), newest last, at most MAX_ACCOUNTS. Storage that cannot be read or written
// (private browsing, a full quota) falls back to this page's memory, so a person who said Continue is not asked
// again on a retry in the same session.

// The sheet's words (VerseGenerateFlow.jsx AIConsentSheet). They keep to Privacy Policy r18 p8: only the description
// is sent (backend planner.mjs describeUserBrief; the Verse's name, address, who can see it and any pictures are not),
// and Anthropic doesn't train on it. The owner's draft said "your description and your answers here"; the other
// answers are not sent, so it names the description only ("it", not "them").
export const AI_CONSENT_COPY = Object.freeze({
  title: "Assemble uses AI",
  body: "To build your Verse, Rora sends the description you write here to Claude, an AI made by Anthropic. Anthropic doesn’t use it to train its models.",
  about: "About AI setup",
  continue: "Continue",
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

/** Has this account said Continue on this device? */
export function hasAiSetupConsent(account, { storage = localStore } = {}) {
  const key = accountKey(account);
  if (!key) return false;
  return remembered.has(key) || readList(storage).includes(key);
}

/** "Continue": remember it for this account on this device. Returns whether it reached storage. */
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
