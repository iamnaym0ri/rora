// Release 2.2.19z (owner, 23 Nov; App Store guideline 5.1.2(i)): before the first Assemble, Create Verse asks once
// whether the description may go to Anthropic's AI. The answer belongs to the ACCOUNT, on any device (owner #2680:
// "Per account, not per device"): the server keeps it (GET/POST /rora/main/verse-create/ai-consent), and this device
// keeps a cache of the accounts it knows said yes, so a known yes never waits for the network.
//
// - Assemble: a cached yes assembles at once. Otherwise one GET: consented -> cache it and assemble, no sheet; not
//   consented, or a GET that fails (offline, 5xx) -> the sheet, the safe default.
// - "Build my Verse": cache the yes, mark it pending, POST it, and assemble without waiting. A POST that fails keeps the
//   cache and the pending mark, and the next Create Verse sends it again, quietly. Never a block or a toast.
// - "Not now": nothing is sent or remembered.
//
// The device lists hold account ids (no names), newest last, at most MAX_ACCOUNTS. Storage that cannot be read or
// written (private browsing, a full quota) falls back to this page's memory, so a person who said yes is not asked
// again in the same session.

// The sheet's words (VerseGenerateFlow.jsx AIConsentSheet): the owner's copy of 23 Nov (#2678, which keeps #2677's
// paragraphs: Anthropic is named as the company that receives the description, as 5.1.2(i) asks; the product name is
// not needed). Checked against Privacy Policy r18 p8 and the code:
// - "match your description to the right blocks, layout and design": the planner picks the Verse's kind, layout, look
//   and starting blocks from the description (backend planner.mjs describeUserBrief).
// - "Only what you describe here is shared": the Verse's name and address are typed on this form too, and they are not
//   sent; the Anthropic request carries Rora's instructions and the description, no user id.
// - "Your name, messages and photos aren't sent to it": none of them is model input (r18 p8).
// - Training: r18 p8 "Anthropic doesn't use this to train its models".
// The last line's "About AI setup" is a link inside the sentence that opens the existing About AI setup sheet.
export const AI_CONSENT_COPY = Object.freeze({
  title: "Your Verse is built with AI",
  paragraphs: Object.freeze([
    "To build your Verse, Rora uses an AI tool from Anthropic to match your description to the right blocks, layout and design.",
    "Only what you describe here is shared. Your name, messages and photos aren’t sent to it, and Anthropic doesn’t use your words to train its AI.",
  ]),
  learnMore: Object.freeze({ before: "To learn more, read ", link: "About AI setup", after: "." }),
  continue: "Build my Verse",
  notNow: "Not now",
});

// The server contract (server/refine cae792f50, mainController.js:1581-1582).
export const AI_CONSENT_PATH = "/rora/main/verse-create/ai-consent";
export const AI_SETUP_COPY_VERSION = "ai-setup-2026-11-23";

export const AI_SETUP_CONSENT_KEY = "rora.aiSetupConsent.v1";
// Accounts whose yes the server has not confirmed yet (a POST that failed or never answered).
export const AI_SETUP_CONSENT_PENDING_KEY = "rora.aiSetupConsentPending.v1";
const ACCOUNT_KEY = /^[A-Za-z0-9_-]{1,128}$/;
const MAX_ACCOUNTS = 16;
const remembered = new Set();
const pendingInMemory = new Set();
const localStore = () => globalThis.localStorage;

function accountKey(account) {
  const key = account == null ? "" : String(account);
  return ACCOUNT_KEY.test(key) ? key : "";
}

function readList(storage, listKey = AI_SETUP_CONSENT_KEY) {
  try {
    const parsed = JSON.parse(storage()?.getItem(listKey) || "[]");
    return Array.isArray(parsed) ? parsed.filter((entry) => typeof entry === "string" && ACCOUNT_KEY.test(entry)) : [];
  } catch {
    return [];
  }
}

function writeList(storage, listKey, list) {
  try {
    storage()?.setItem(listKey, JSON.stringify(list.slice(-MAX_ACCOUNTS)));
    return true;
  } catch {
    return false;
  }
}

/** Does this device know that the account said yes ("Build my Verse", here or on another device)? */
export function hasAiSetupConsent(account, { storage = localStore } = {}) {
  const key = accountKey(account);
  if (!key) return false;
  return remembered.has(key) || readList(storage).includes(key);
}

/** Cache a yes for this account on this device. Returns whether it reached storage. */
export function rememberAiSetupConsent(account, { storage = localStore } = {}) {
  const key = accountKey(account);
  if (!key) return false;
  remembered.add(key);
  return writeList(storage, AI_SETUP_CONSENT_KEY, [...readList(storage).filter((entry) => entry !== key), key]);
}

/** Is this account's yes still waiting for the server? */
export function hasPendingAiSetupConsent(account, { storage = localStore } = {}) {
  const key = accountKey(account);
  return Boolean(key) && (pendingInMemory.has(key) || readList(storage, AI_SETUP_CONSENT_PENDING_KEY).includes(key));
}

function markPending(key, storage) {
  pendingInMemory.add(key);
  writeList(storage, AI_SETUP_CONSENT_PENDING_KEY, [...readList(storage, AI_SETUP_CONSENT_PENDING_KEY).filter((entry) => entry !== key), key]);
}

function clearPending(key, storage) {
  pendingInMemory.delete(key);
  const list = readList(storage, AI_SETUP_CONSENT_PENDING_KEY);
  if (list.includes(key)) writeList(storage, AI_SETUP_CONSENT_PENDING_KEY, list.filter((entry) => entry !== key));
}

// One POST of the yes. Resolves true when the server has it; never throws.
async function sendConsent(key, { write, storage }) {
  try {
    await write({ copyVersion: AI_SETUP_COPY_VERSION });
    clearPending(key, storage);
    return true;
  } catch {
    return false;
  }
}

/**
 * Assemble my Verse: may it assemble now (true), or does the sheet ask first (false)? `read` is the GET and resolves
 * to its answer. A yes cached on this device needs no read; a read that fails asks.
 */
export async function aiConsentBeforeAssemble(account, { read, storage = localStore } = {}) {
  if (hasAiSetupConsent(account, { storage })) return true;
  const key = accountKey(account);
  if (!key || typeof read !== "function") return false;
  try {
    const answer = await read();
    if (answer?.consented !== true) return false;
  } catch {
    return false;
  }
  rememberAiSetupConsent(key, { storage });
  return true;
}

/**
 * "Build my Verse": cache the yes, mark it pending and POST it (`write` takes the body). The caller assembles without
 * waiting; the promise only says whether the server has it.
 */
export function consentToAiSetup(account, { write, storage = localStore } = {}) {
  const key = accountKey(account);
  if (!key) return Promise.resolve(false);
  rememberAiSetupConsent(key, { storage });
  markPending(key, storage);
  return typeof write === "function" ? sendConsent(key, { write, storage }) : Promise.resolve(false);
}

/** The next Create Verse: a yes the server never confirmed is sent again, quietly. */
export function retryPendingAiSetupConsent(account, { write, storage = localStore } = {}) {
  const key = accountKey(account);
  if (!key || typeof write !== "function" || !hasPendingAiSetupConsent(key, { storage })) return Promise.resolve(false);
  return sendConsent(key, { write, storage });
}

/** Tests only: forget the in-memory answers. */
export function resetAiSetupConsentMemory() {
  remembered.clear();
  pendingInMemory.clear();
}
