import { useCallback, useEffect, useState } from "react";
import axios from "../../../axios.jsx";
import { nativeSessionBoundary } from "../../../platform/sessionBoundary.js";
import { sharedPostReadPath, validateSharedPostRead } from "./sharedPostRead.js";
import { cachedGet } from "../../../platform/resourceCache.js";

// Shared posts in chat, cached (refinement list 02 A1; owner: "posts in chat to
// be cached as well"). One entry per account and post id for the app session:
// the post's packet and whether this viewer may see it. Reopening a chat shows
// its shared posts from here with no read; a post is read again at most once
// per 5 minutes while it is on screen, or after a gap read of its conversation
// (`markSharedPostsGap`; the floor poll's gap reads only check what is due,
// `checkSharedPostsDue`). A revalidation keeps the card shown until its answer;
// a post deleted or held since says so then. The chat's card (SharedFeedPost)
// and a reply's quote of it (sharedPostAvailability) share the one read.
// Another account never sees an entry, and a session reset forgets them all.

export const SHARED_POST_FRESH_MS = 5 * 60 * 1000;
// A read that failed (not a final answer) may be asked again after this.
const FAILED_RETRY_MS = 60 * 1000;
const MAX_POSTS = 300;

const entries = new Map();
const listeners = new Map();
let gapEpoch = 0;
const gapListeners = new Set();

nativeSessionBoundary.onReset(() => {
  entries.clear();
  gapEpoch += 1;
});

const keyOf = (contentId) => `${nativeSessionBoundary.account() ?? ""}:${contentId}`;

function emit(key) {
  for (const fn of listeners.get(key) || []) fn();
}

function store(key, entry) {
  entries.delete(key);
  entries.set(key, entry);
  while (entries.size > MAX_POSTS) entries.delete(entries.keys().next().value);
  emit(key);
}

// "checking" (nothing known yet), "available" (a member's packet), "hidden"
// (not ours to show: join to view, or no packet), "gone" (deleted or held
// since: final), "error" (the read failed; nothing known).
function statusOf(data) {
  return data.access === "member" && data.packet ? "available" : "hidden";
}

/** What is known of a post now (a snapshot), or null. */
export function sharedPostEntry(contentId) {
  return contentId ? entries.get(keyOf(contentId)) || null : null;
}

function stale(entry, now) {
  if (!entry || entry.reading) return false;
  if (entry.status === "gone") return false;
  if (entry.status === "error") return now - entry.readAt >= FAILED_RETRY_MS;
  return entry.epoch !== gapEpoch || now - entry.readAt >= SHARED_POST_FRESH_MS;
}

/**
 * Reads the post when nothing is known, or revalidates it when it is due
 * (`force`: a retry asked for). `target` is `{ contentId, threadId, messageId }`
 * (the shared message the read goes through).
 */
export function readSharedPost(target, { force = false, now = Date.now() } = {}) {
  if (!target?.contentId) return null;
  const key = keyOf(target.contentId);
  const known = entries.get(key) || null;
  if (known && !force && !stale(known, now)) return known;
  if (known?.reading) return known;
  const account = nativeSessionBoundary.capture();
  const reading = { ...(known || { status: "checking", packet: null, access: null, previewPath: null }), reading: true };
  store(key, reading);
  // Revalidated with its ETag (list 03 part 2): unchanged, the server answers
  // 304 and the post shown stays as it is.
  const shown = known && (known.status === "available" || known.status === "hidden") ? known : null;
  void Promise.resolve()
    .then(() => cachedGet(axios, sharedPostReadPath(target), { etag: shown?.etag || null }))
    .then((answer) => {
      if (answer.status === 304 && shown) {
        return { status: shown.status, packet: shown.packet, access: shown.access, previewPath: shown.previewPath, etag: shown.etag };
      }
      const result = validateSharedPostRead(answer.data, target.contentId);
      return { status: statusOf(result), packet: result.packet || null, access: result.access, previewPath: result.previewPath || null,
        etag: answer.etag || null };
    })
    .catch((error) => {
      if (error?.response?.status === 404 && error?.response?.data?.code === "post_unavailable") {
        return { status: "gone", packet: null, access: null, previewPath: null };
      }
      // A passing failure keeps what was shown; with nothing shown it is an error.
      return known && known.status !== "error" && known.status !== "checking"
        ? { ...known, reading: false }
        : { status: "error", packet: null, access: null, previewPath: null };
    })
    .then((next) => {
      if (!nativeSessionBoundary.current(account) || entries.get(key) !== reading) return;
      store(key, { ...next, reading: false, readAt: Date.now(), epoch: gapEpoch });
    });
  return entries.get(key);
}

/** A gap read of a conversation: every shared post shown may have changed. */
export function markSharedPostsGap() {
  gapEpoch += 1;
  for (const fn of gapListeners) fn();
}

/**
 * The open conversation's floor poll (a gap read every 60 s while realtime is
 * live) when nothing rang: a post shown is read again only once it is due (5
 * minutes, or a failed read's retry), not on every floor tick. 2.2.19u: the
 * shared posts of an open chat were re-read every ~63 s, all 304.
 */
export function checkSharedPostsDue() {
  for (const fn of gapListeners) fn();
}

/** A post on screen: read now when due, then on every gap or due check until the returned stop. */
export function watchSharedPost(target) {
  readSharedPost(target);
  const onGap = () => readSharedPost(target);
  gapListeners.add(onGap);
  return () => { gapListeners.delete(onGap); };
}

/**
 * The cached post for a shared message, read (or revalidated) only while
 * `active` (on screen). Returns the entry (or a "checking" stand-in) and a retry.
 */
export function useSharedPost(target, { active = true } = {}) {
  const contentId = target?.contentId ? String(target.contentId) : "";
  const key = contentId ? keyOf(contentId) : "";
  const [, setVersion] = useState(0);
  useEffect(() => {
    if (!key) return undefined;
    const rerender = () => setVersion((n) => n + 1);
    const set = listeners.get(key) || new Set();
    set.add(rerender);
    listeners.set(key, set);
    return () => {
      set.delete(rerender);
      if (set.size === 0) listeners.delete(key);
    };
  }, [key]);
  useEffect(() => {
    if (!key || !active) return undefined;
    return watchSharedPost(target);
    // The target is read through its key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, active]);
  const retry = useCallback(() => { if (target?.contentId) readSharedPost(target, { force: true }); }, [target]);
  const entry = key ? entries.get(key) : null;
  return { entry: entry || { status: "checking", packet: null, access: null, previewPath: null }, retry };
}
