// Release 2.2.17 (owner items 7 and 11): pure pieces of the Aesthetic profile's
// Message button and profile editor, kept free of React and axios so node tests
// can pin them.

const text = (value) => String(value ?? "").trim();

// ── Message button (item 7) ─────────────────────────────────────────────────

export function readDmThreadId(response) {
  const thread = response?.data?.thread;
  const id = thread && typeof thread === "object" ? thread.id : null;
  return id == null || id === "" ? null : id;
}

/**
 * What to tell the member, in place under the button, when POST /verses/dm/thread
 * fails. The request contract is unchanged; only the failure is no longer silent.
 */
export function dmOpenFailure(error, displayName = "") {
  const name = text(displayName) || "This account";
  const response = error?.response;
  if (!response) {
    return { kind: "network", message: "Couldn't reach Rora. Check your connection and try again." };
  }
  const status = Number(response.status);
  const code = text(response.data?.code);
  if (code === "dm_policy_blocked") {
    return { kind: "policy", message: `${name} isn't accepting messages from you right now.` };
  }
  if (code === "blocked_contact") {
    return { kind: "unavailable", message: "You can't message this account." };
  }
  if (code === "contact_authority_unavailable" || status === 503) {
    return { kind: "retry", message: "Messages aren't available right now. Try again in a moment." };
  }
  if (status === 403) {
    // The Verse's own follower rule answers in words ("This user only accepts DMs from followers").
    const serverText = text(response.data?.error);
    const usable = serverText && serverText !== "Contact is unavailable";
    return { kind: "policy", message: usable ? (/[.!?]$/.test(serverText) ? serverText : `${serverText}.`) : `${name} isn't accepting messages from you right now.` };
  }
  if (status === 404) return { kind: "unavailable", message: "This account isn't available to message." };
  if (status === 401) return { kind: "auth", message: "Sign in again to send messages." };
  return { kind: "retry", message: "Couldn't open the conversation. Try again." };
}

// ── Profile editor (item 11) ────────────────────────────────────────────────

const FIELD_NAMES = { username: "username", displayName: "display name", bio: "bio", links: "links" };

export function profileSaveMessage(outcome) {
  if (!outcome) return "";
  if (outcome.outcome === "saved") return outcome.profile ? "Profile saved" : "Settings saved";
  if (outcome.outcome === "held") {
    const names = (outcome.fields || []).map((field) => FIELD_NAMES[field] || field);
    if (!names.length) return "Your change is waiting for review";
    return `Your ${names.join(" and ")} ${names.length > 1 ? "are" : "is"} waiting for review`;
  }
  return "";
}

/**
 * The upload answer for a banner or picture. The server stages a new image in
 * a pending slot and releases it after checks (verseProfileMediaAdmission.js),
 * so `pending: true` means "submitted, not live yet", not "failed".
 */
export function profileMediaUploadResult(response) {
  const data = response?.data || {};
  const url = typeof data.url === "string" ? data.url.trim() : "";
  const state = text(data._moderation?.admission?.state).toLowerCase();
  if (state === "refused" || state === "failed") return { status: "refused", url };
  if (data.pending === true) return { status: "pending", url, state: state || "checking" };
  if (data.ok === true && url) return { status: "live", url };
  return { status: "unknown", url };
}

// Session memory of a picture that is still being checked, so leaving and
// reopening the editor keeps showing "processing" with the member's preview.
const pendingMedia = new Map();
const mediaKey = (owner, kind) => `${owner ?? "self"}::${kind}`;

export function rememberPendingProfileMedia(owner, kind, entry) {
  pendingMedia.set(mediaKey(owner, kind), { ...entry, at: Date.now() });
}

export function readPendingProfileMedia(owner, kind) {
  return pendingMedia.get(mediaKey(owner, kind)) || null;
}

/** Forget a pending picture once the live one has changed to something new. */
export function settlePendingProfileMedia(owner, kind, liveUrl) {
  const entry = pendingMedia.get(mediaKey(owner, kind));
  if (!entry) return null;
  if (text(liveUrl) && text(liveUrl) !== text(entry.liveAtUpload)) {
    pendingMedia.delete(mediaKey(owner, kind));
    return null;
  }
  return entry;
}

export function forgetPendingProfileMedia(owner, kind) {
  pendingMedia.delete(mediaKey(owner, kind));
}

// ── "My profile changed" signal ─────────────────────────────────────────────
// The editor announces a confirmed save; the own profile (mounted underneath)
// refreshes itself with the pull-to-refresh spinner when it is visible again.

const savedListeners = new Set();

export function announceAestheticProfileSaved(detail = {}) {
  for (const listener of [...savedListeners]) {
    try { listener(detail); } catch { /* one listener must not break the others */ }
  }
}

export function subscribeAestheticProfileSaved(listener) {
  if (typeof listener !== "function") return () => {};
  savedListeners.add(listener);
  return () => { savedListeners.delete(listener); };
}
