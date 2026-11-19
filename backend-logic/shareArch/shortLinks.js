// Release 2.2.19k (owner brief S7, E1–E4; contract S7 "Hosts"): the short share links.
//
//   post:    https://post.rorasocial.com/<post id>
//   Verse:   https://invite.rorasocial.com/<verse address>             (a public Verse)
//            https://invite.rorasocial.com/<10-char token>/<address>   (an invite: invite-only Verses)
//   profile: https://profile.rorasocial.com/<username>
//
// The hosts are the owner's DNS. Until all three answer with Rora's association file, the server keeps returning the
// long links (/s/…, /join/<token>), so nothing it hands out can point at a host that does not resolve yet. The probe
// is cached; a failed probe is retried after a minute, a passed one is re-checked every ten.
import { randomInt } from "node:crypto";
import { logger } from "../shared/logger.js";

export const SHORT_HOSTS = Object.freeze({
  post: "https://post.rorasocial.com",
  invite: "https://invite.rorasocial.com",
  profile: "https://profile.rorasocial.com",
});

export const SHORT_INVITE_TOKEN_LENGTH = 10;
const TOKEN_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
export const SHORT_INVITE_TOKEN = /^[A-Za-z0-9]{10}$/;
export const VERSE_ADDRESS = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/i;
export const POST_ID = /^[1-9][0-9]{0,18}$/;
export const USERNAME = /^[A-Za-z0-9._]{1,30}$/;

/** A 10-character invite token, [A-Za-z0-9] (62^10, about 59.5 bits), uniformly random. */
export function generateShortInviteToken() {
  let out = "";
  for (let i = 0; i < SHORT_INVITE_TOKEN_LENGTH; i += 1) out += TOKEN_ALPHABET[randomInt(TOKEN_ALPHABET.length)];
  return out;
}

const clean = (value) => String(value ?? "").trim();

export function postShortUrl(postId) {
  const id = clean(postId);
  return POST_ID.test(id) ? `${SHORT_HOSTS.post}/${id}` : null;
}

export function verseShortUrl(address) {
  const value = clean(address).toLowerCase();
  return VERSE_ADDRESS.test(value) ? `${SHORT_HOSTS.invite}/${value}` : null;
}

export function inviteShortUrl(token, address) {
  const t = clean(token);
  const a = clean(address).toLowerCase();
  return SHORT_INVITE_TOKEN.test(t) && VERSE_ADDRESS.test(a) ? `${SHORT_HOSTS.invite}/${t}/${a}` : null;
}

export function profileShortUrl(username) {
  const name = clean(username).replace(/^@+/, "");
  return USERNAME.test(name) ? `${SHORT_HOSTS.profile}/${name}` : null;
}

// ── Are the hosts live? ─────────────────────────────────────────────────────────────────────────────────────────
const PASS_TTL_MS = 10 * 60_000;
const FAIL_TTL_MS = 60_000;
let probe = { live: false, expires: 0, pending: null };

async function hostAnswers(origin, fetchImpl) {
  const response = await fetchImpl(`${origin}/.well-known/assetlinks.json`, {
    redirect: "manual", signal: AbortSignal.timeout(3000), headers: { accept: "application/json" },
  });
  if (response.status !== 200) return false;
  const body = await response.json().catch(() => null);
  if (!(Array.isArray(body) && body.some((entry) => entry?.target?.package_name === "com.rorasocial.app"))) return false;
  // The host resolving is not enough: the website deploy carrying the short-link rules must be live, so the bare host
  // answers its 308 to rorasocial.com (vercel.json). Before that deploy the host serves the plain site.
  const bare = await fetchImpl(`${origin}/`, { redirect: "manual", signal: AbortSignal.timeout(3000) });
  return bare.status === 308 && String(bare.headers?.get?.("location") || "").replace(/\/+$/, "") === "https://rorasocial.com";
}

// Tests pin the answer (no network); production never sets it and reads no variable.
let pinned = null;
/** Tests only: `true`/`false` pins the answer, `null` probes again. */
export function pinShortLinksForTests(value) {
  pinned = value === true || value === false ? value : null;
}

/**
 * True once every short host serves Rora's association file and the website's short-link rules (the bare host's 308).
 * Never throws.
 */
export async function shortLinksLive({ fetchImpl = globalThis.fetch, now = Date.now() } = {}) {
  if (pinned !== null) return pinned;
  if (probe.expires > now) return probe.live;
  if (!probe.pending) {
    probe.pending = Promise.all(Object.values(SHORT_HOSTS).map((origin) => hostAnswers(origin, fetchImpl).catch(() => false)))
      .then((answers) => {
        const live = answers.every(Boolean);
        if (live !== probe.live) logger.info({ live, context: "shortLinks.probe" }, "Short link hosts checked");
        probe = { live, expires: Date.now() + (live ? PASS_TTL_MS : FAIL_TTL_MS), pending: null };
        return live;
      })
      .catch(() => { probe = { live: false, expires: Date.now() + FAIL_TTL_MS, pending: null }; return false; });
  }
  return probe.pending;
}

export function resetShortLinkProbe() {
  probe = { live: false, expires: 0, pending: null };
}
