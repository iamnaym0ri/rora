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
  pendingMedia.set(mediaKey(owner, kind), { state: "checking", ...entry, at: Date.now() });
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

// ── Pictures being checked (release 2.2.18, owner item 15: "checks are stuck") ──
// A new picture or banner is watched until its check is decided, whether or not the editor stays open. The
// settings read says whether the slot is still being checked (`pendingProfileMedia`, "awaiting_review" once a
// person has to look); once it isn't, the persona says whether the picture went live, and the server's decision
// (`profileMediaDecisions`, when it sends one) says whether it was refused. "Checking" can no longer outlive its
// check: a slot that is no longer pending but shows no change is let go after a few looks.

/** What one look found, for the entry remembered at upload. Pure, so tests can pin it. */
export function pendingMediaOutcome({ entry, pendingView, decision, live }) {
  if (!entry) return { outcome: "none" };
  const state = text(pendingView?.admission?.state).toLowerCase();
  if (state === "checking" || state === "awaiting_review") return { outcome: "pending", state };
  const decided = text(decision?.state).toLowerCase();
  const liveNow = text(live);
  if (decided === "refused" || decided === "failed") return { outcome: "refused" };
  if (liveNow && liveNow !== text(entry.liveAtUpload)) return { outcome: "released", live: liveNow };
  if (decided === "released") return { outcome: "released", live: liveNow };
  return { outcome: "unsettled" };
}

export const PENDING_WATCH_STEPS_MS = Object.freeze([3_000, 5_000, 8_000, 12_000]);
export const PENDING_WATCH_EVERY_MS = 15_000;
export const PENDING_WATCH_FOR_MS = 20 * 60_000;
export const PENDING_UNSETTLED_LOOKS = 4;

const watchers = new Map();
const mediaListeners = new Set();

/** Hear every change to a watched picture: `{ owner, kind, outcome, state? }`. Returns the unsubscribe. */
export function subscribePendingProfileMedia(listener) {
  if (typeof listener !== "function") return () => {};
  mediaListeners.add(listener);
  return () => { mediaListeners.delete(listener); };
}

function notifyMedia(detail) {
  for (const listener of [...mediaListeners]) {
    try { listener(detail); } catch { /* one listener must not break the others */ }
  }
  return mediaListeners.size;
}

/**
 * Watch one pending picture. `get()` resolves the settings read's data, `readLive()` the persona's current URL for
 * this kind. `onReleased(live)` runs once it is live; `onRefusedUnseen()` runs when it was refused and no editor is
 * listening to say so in place. One watcher per picture; calling again while one runs just returns its stop.
 */
export function watchPendingProfileMedia({
  owner, kind, get, readLive, onReleased, onRefusedUnseen,
  schedule = (fn, ms) => setTimeout(fn, ms), cancel = (id) => clearTimeout(id), now = () => Date.now(),
}) {
  const key = mediaKey(owner, kind);
  if (watchers.has(key)) return watchers.get(key).stop;
  let step = 0;
  let unsettled = 0;
  let timer = null;
  let stopped = false;
  const startedAt = now();
  const stop = () => {
    stopped = true;
    if (timer != null) cancel(timer);
    timer = null;
    if (watchers.get(key)?.stop === stop) watchers.delete(key);
  };
  const settle = (detail) => {
    pendingMedia.delete(key);
    stop();
    return notifyMedia({ owner, kind, ...detail });
  };
  const next = () => {
    if (stopped) return;
    // Past the window it stays "Checking" quietly; opening the editor again starts a new watch.
    if (now() - startedAt > PENDING_WATCH_FOR_MS) { stop(); return; }
    timer = schedule(tick, PENDING_WATCH_STEPS_MS[step] ?? PENDING_WATCH_EVERY_MS);
    step += 1;
  };
  const tick = async () => {
    timer = null;
    if (stopped) return;
    const entry = pendingMedia.get(key);
    if (!entry) { stop(); return; }
    try {
      const settings = await get();
      if (stopped) return;
      const pendingView = settings?.pendingProfileMedia?.[kind] || null;
      const decision = settings?.profileMediaDecisions?.[kind] || null;
      const live = pendingView ? "" : await readLive();
      if (stopped) return;
      const result = pendingMediaOutcome({ entry, pendingView, decision, live });
      if (result.outcome === "pending") {
        if (entry.state !== result.state) {
          pendingMedia.set(key, { ...entry, state: result.state });
          notifyMedia({ owner, kind, outcome: "pending", state: result.state });
        }
      } else if (result.outcome === "released") {
        settle(result);
        onReleased?.(result.live);
        return;
      } else if (result.outcome === "refused") {
        if (!settle(result)) onRefusedUnseen?.();
        return;
      } else if (result.outcome === "unsettled") {
        unsettled += 1;
        if (unsettled >= PENDING_UNSETTLED_LOOKS) { settle(result); return; }
      }
    } catch { /* the next look tries again; nothing to tell the member yet */ }
    next();
  };
  watchers.set(key, { stop });
  next();
  return stop;
}

/** Whether a picture is being watched now (tests and diagnostics). */
export function isWatchingProfileMedia(owner, kind) {
  return watchers.has(mediaKey(owner, kind));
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
