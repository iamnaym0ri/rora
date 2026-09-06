import { api } from "./api.js";
import { shortId } from "./format.js";

const DEFAULT_TIERS = ["mod", "admin", "root"];

function sortByTier(accounts = []) {
  const tierRank = new Map([
    ["root", 0],
    ["admin", 1],
    ["mod", 2],
  ]);

  return [...accounts].sort((left, right) => {
    const rankDiff = (tierRank.get(left?.tier) ?? 99) - (tierRank.get(right?.tier) ?? 99);
    if (rankDiff !== 0) return rankDiff;
    return String(left?.username || "").localeCompare(String(right?.username || ""));
  });
}

/**
 * Load the privileged account directory for the tiers the viewer may list.
 *
 * `byId` maps an account id to the WHOLE ACCOUNT OBJECT, not to a username.
 * That distinction is the entire content of finding F-01: `format.js` used to
 * export a second `getAccountLabel(id, map)` that expected `Map<id, username>`,
 * two screens handed it this map instead, and React was asked to render an
 * object as a child — which unmounts the tree and leaves a blank page.
 *
 * There is now one directory shape and one label helper (`describeOperator`),
 * and the ambiguous second helper is gone, so the mistake has nowhere to live.
 */
// R1 / F-26 — a SESSION-SCOPED cache.
//
// Four screens each fetched the directory independently, and the Audit log
// fetched all three tiers on every page change. The cache is keyed by the
// viewing account so a different operator never reads the previous one's
// resolutions, and `clearAccountDirectoryCache()` is called on logout, on an
// identity change and on a 401 — an account list is not something to leave
// lying around after the session that was allowed to see it has ended.
let cacheOwner = "";
const cache = new Map();

export function clearAccountDirectoryCache() {
  cacheOwner = "";
  cache.clear();
}

/** Scope the cache to the viewing account; a change empties it. */
export function setAccountDirectoryOwner(accountId) {
  const owner = String(accountId || "");
  if (owner !== cacheOwner) {
    cacheOwner = owner;
    cache.clear();
  }
}

export async function loadAccountDirectory(tiers = DEFAULT_TIERS, { fresh = false } = {}) {
  const uniqueTiers = Array.from(new Set((tiers || []).filter(Boolean)));
  const key = [...uniqueTiers].sort().join(",");
  if (!fresh && cache.has(key)) return cache.get(key);
  const payloads = await Promise.all(
    uniqueTiers.map((tier) => api.get("/accounts", { query: { tier } }).catch(() => ({ accounts: [] }))),
  );

  const accounts = sortByTier(
    payloads.flatMap((payload) => (Array.isArray(payload?.accounts) ? payload.accounts : [])),
  );

  const byId = new Map();
  accounts.forEach((account) => {
    byId.set(account.id, account);
  });

  const directory = { accounts, byId };
  cache.set(key, directory);
  return directory;
}

/**
 * The one way to render an actor id in this portal.
 *
 * Always returns strings, never an object, and distinguishes the four cases an
 * operator actually needs to tell apart:
 *
 *   resolved   a privileged account this viewer may list        → its username
 *   system     an automated actor with no account id            → its own name
 *   absent     no actor recorded (an unassigned row, say)       → the caller's word
 *   unresolved an id the viewer cannot resolve to a name        → a short id,
 *              with the full id kept for inspection and copying
 *
 * "unresolved" is deliberately not "unknown": a mod cannot list admin accounts,
 * so an admin's id is unresolvable FOR THEM while being perfectly well known to
 * the platform. Saying "Unknown" there would be false.
 */
export function describeOperator(accountId, byId, { absentLabel = "Unassigned", systemLabel = "System" } = {}) {
  const id = accountId == null ? "" : String(accountId).trim();

  if (!id) {
    return { kind: "absent", label: absentLabel, fullId: "", title: "", resolved: false };
  }

  if (SYSTEM_ACTOR_IDS.has(id)) {
    return { kind: "system", label: SYSTEM_ACTOR_IDS.get(id) || systemLabel, fullId: id, title: id, resolved: true };
  }

  const account = byId instanceof Map ? byId.get(id) : byId?.[id];
  if (account?.username) {
    return {
      kind: "resolved",
      label: account.username,
      fullId: id,
      title: `${account.username} · ${account.tier || "unknown tier"} · ${id}`,
      resolved: true,
      tier: account.tier || null,
      status: account.status || null,
    };
  }

  return {
    kind: "unresolved",
    label: shortId(id, 8),
    fullId: id,
    title: `Account id ${id} — not resolvable with your current access`,
    resolved: false,
  };
}

// Non-human actors that appear in run and audit records. They carry no
// privileged account row, so the directory can never resolve them and rendering
// a truncated id for them would be actively misleading.
const SYSTEM_ACTOR_IDS = new Map([
  ["rora.observer.resident", "Observer"],
  ["rora.automation.cycle", "Automation"],
  ["system", "System"],
]);

/** Convenience for the common case: just the display string. */
export function getAccountName(accountId, byId, fallback = "Unassigned") {
  return describeOperator(accountId, byId, { absentLabel: fallback }).label;
}
