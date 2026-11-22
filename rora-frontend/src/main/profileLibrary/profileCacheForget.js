import { resourceCache as defaultCache } from "../../platform/resourceCache.js";
import { nativeSessionBoundary } from "../../platform/sessionBoundary.js";
import { FEED_FIRST_PAGE_KEY } from "../sections/feedFirstPage.js";

// A block or a restriction forgets that person's cached profile (refinement
// list 02 correction): the profile cache (ProfileSection, resourceCache) must
// never show their header again after the viewer blocked or restricted them.
// Unblocking forgets it too, so the next open reads what is true now. A block
// also ends the friendship, so the viewer's friends list is read again.
//
// Blocks are written from several places (the block dialog, the block or
// restrict sheet, Settings' blocked list), so this listens where they all go:
// the app's API client, after the server agreed.

const BLOCKS_PATH = /^(?:https?:\/\/[^/]+)?\/rora\/main\/settings\/blocks(?:\/(\d+))?\/?(?:\?.*)?$/;

/** The person a successful block, restrict or unblock write was about, or null. */
export function blockWriteTarget(config = {}) {
  const method = String(config?.method || "").toLowerCase();
  const match = String(config?.url || "").match(BLOCKS_PATH);
  if (!match) return null;
  if (method === "delete" && match[1]) return Number(match[1]);
  if (method !== "post" || match[1]) return null;
  let body = config.data;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  const id = Number(body?.targetUserId);
  return Number.isFinite(id) && id > 0 ? id : null;
}

/** Forgets `personId`'s profile entries for `account`: their profile, any username lookup naming them, and the friends list. */
export function forgetPersonProfile(cache, account, personId) {
  const id = Number(personId);
  if (!cache || account == null || !(id > 0)) return 0;
  let count = cache.forgetWhere(account, `profile:${id}`, (_, key) => key === `profile:${id}`);
  count += cache.forgetWhere(account, "profile.resolve:", (data) => Number(data?.userId) === id);
  cache.invalidate("main.friends", account);
  // The Joined feed's kept first page may hold their posts (list 03 A4).
  cache.remove(account, FEED_FIRST_PAGE_KEY);
  return count;
}

const installed = new WeakSet();

/** Hooks the app's API client once: every successful block write forgets that person's profile. */
export function installBlockForgetsProfiles(client, { cache = defaultCache, account = () => nativeSessionBoundary.account() } = {}) {
  if (!client?.interceptors?.response || installed.has(client)) return;
  installed.add(client);
  client.interceptors.response.use((response) => {
    const person = blockWriteTarget(response?.config);
    if (person) forgetPersonProfile(cache, account(), person);
    return response;
  });
}
