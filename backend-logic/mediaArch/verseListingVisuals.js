// Release 2.2.19k (owner brief S4, G1-G4): a listed Verse's pictures for everyone who can see the listing.
//
// Owner, 19 Nov 2026: "show them" — listed Verses show their pictures (hero, background, banner) to anyone who can see
// the listing, in cards and the Verse preview, invite-only Verses included. Their posts, rooms and members stay
// private.
//
// The rule, applied only when the ordinary media authority has already refused a SIGNED-IN viewer:
//   · the object is one of the Verse's CURRENT three pictures (showcase heroImageUrl, backgroundImageUrl,
//     browseAnimationUrl, as resolveVerseHeroImages resolves them) — the Verse is named by the object's own storage
//     key (verse/<id>/…), never by the request;
//   · the Verse is active, not predefined and available, and the object is not under a copyright use restriction
//     (migration 62's verse_listing_visual_ok_v1);
//   · the object itself is servable: an owned object not deleted, or a Resource that is active and `clean`.
// Anything uncertain fails closed. A replaced picture stops being admitted within the cache window (30 s).
// A NEW picture is admitted at once (REFINEMENT List 03 S2, "updates win over caches"): see currentVisual below.
import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";
import { resolveHeroFromParts } from "../verseArch/shared/verseHeroImage.js";
import { effectiveBuilderSurfaceFromParts } from "../verseArch/shared/verseOwnerSurface.js";
import { resolveOwnMediaUrl } from "./mediaReference.js";

const VERSE_KEY = /^verse\/([1-9]\d{0,9})\//;
const RESOURCE_ROUTE = /\/verses\/([1-9]\d{0,9})\/resources\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/content(?:[?#]|$)/i;
const TTL_MS = 30_000;
// A miss on a cached list is re-read at most this often per Verse, so refusals cannot turn into a read per request.
const MISS_REREAD_MS = 1_000;
const cache = new Map();
export const LISTING_SLOTS = Object.freeze(["hero", "background", "banner"]);

/** The Verse a stored object belongs to, from its key (verse/<id>/…), or null. */
export function verseIdFromObjectKey(objectKey) {
  const m = VERSE_KEY.exec(String(objectKey || ""));
  return m ? Number(m[1]) : null;
}

/** One picture URL as coordinates: { bucket, objectKey } (media gateway) or { verseId, resourceId } (resource route). */
export function decodeVisualUrl(url) {
  const value = String(url || "").trim();
  if (!value) return null;
  const own = resolveOwnMediaUrl(value);
  if (own) return { bucket: own.bucket, objectKey: own.objectKey };
  const route = RESOURCE_ROUTE.exec(value);
  if (route) return { verseId: Number(route[1]), resourceId: route[2].toLowerCase() };
  return null;
}

/** The Verse's current three pictures as coordinates, from projected parts (no full compiled_payload read). */
export function currentVisualsFromParts({ builderConfig = null, manifest = null, heroUi = null } = {}) {
  const hero = resolveHeroFromParts({ builderConfig: effectiveBuilderSurfaceFromParts({ builderConfig, manifest }), heroUi }) || {};
  const urls = { hero: hero.heroImageUrl || null, background: hero.backgroundImageUrl || null, banner: hero.browseAnimationUrl || null };
  const out = [];
  for (const slot of LISTING_SLOTS) {
    const decoded = decodeVisualUrl(urls[slot]);
    if (decoded) out.push({ slot, url: urls[slot], ...decoded });
  }
  return out;
}

async function loadVerseVisuals(verseId, db) {
  const now = Date.now();
  const hit = cache.get(verseId);
  if (hit && hit.expires > now) return hit.value;
  let value = null;
  try {
    const { data, error } = await db.from("verses")
      .select("verse_id, status, is_predefined, builder_config, manifest:compiled_payload->manifest, heroUi:compiled_payload->routes->feed->features->0->props->ui")
      .eq("verse_id", verseId).maybeSingle();
    if (error) throw error;
    if (data && data.status === "active" && data.is_predefined !== true) {
      value = { verseId, visuals: currentVisualsFromParts({ builderConfig: data.builder_config, manifest: data.manifest, heroUi: data.heroUi }) };
    }
  } catch (err) {
    logger.warn({ err: { code: err?.code, message: err?.message }, verseId, where: "verseListingVisuals.load" }, "Verse pictures unavailable");
    return null; // not cached: a transient failure must not stick
  }
  cache.set(verseId, { value, expires: now + TTL_MS, loadedAt: now });
  return value;
}

// The Verse's current picture that `matches`, or null. A picture set after the list was cached is not in it yet, so
// before refusing, a cached list older than MISS_REREAD_MS is read again once: a new hero, background or banner is
// servable at once, on every instance and whichever write path changed it. A match costs nothing extra. The rule is
// unchanged: only the Verse's current pictures match, and the object's own state is still read on every request.
async function currentVisual(verseId, db, matches) {
  const hit = cache.get(verseId);
  const verse = await loadVerseVisuals(verseId, db);
  const match = verse?.visuals.find(matches);
  if (match) return match;
  const now = Date.now();
  if (!hit || hit.expires <= now || now - hit.loadedAt < MISS_REREAD_MS) return null;
  cache.delete(verseId);
  return (await loadVerseVisuals(verseId, db))?.visuals.find(matches) || null;
}

async function listingAllowed(verseId, objectId, db) {
  try {
    const { data, error } = await db.rpc("verse_listing_visual_ok_v1", { p_verse_id: verseId, p_object_id: objectId || null });
    if (error) throw error;
    return data === true;
  } catch (err) {
    logger.warn({ err: { code: err?.code, message: err?.message }, verseId, where: "verseListingVisuals.rule" }, "Listing rule unavailable");
    return false;
  }
}

/**
 * A media-gateway object ({ bucket, objectKey }) that is a current picture of its Verse, admitted to a signed-in
 * viewer. Returns the object row to stream ({ bucket, object_key, audience }) or null.
 */
export async function admitListingVisualObject({ bucket, objectKey, viewerId }, deps = {}) {
  const db = deps.supabase || supabase;
  if (!viewerId || !bucket || !objectKey) return null;
  const verseId = verseIdFromObjectKey(objectKey);
  if (!verseId) return null;
  const match = await currentVisual(verseId, db, (v) => v.bucket === bucket && v.objectKey === objectKey);
  if (!match) return null;
  // The object behind the picture must itself be servable.
  const [{ data: owned }, { data: resource }] = await Promise.all([
    db.from("owned_media_objects").select("id, bucket, object_key, deleted_at").eq("bucket", bucket).eq("object_key", objectKey).maybeSingle(),
    db.from("verse_resources").select("id, verse_id, status, moderation_status, deleted_at").eq("storage_bucket", bucket).eq("storage_object_key", objectKey).maybeSingle(),
  ]);
  if (owned) {
    if (owned.deleted_at) return null;
    if (!(await listingAllowed(verseId, owned.id, db))) return null;
    return { id: owned.id, bucket, object_key: objectKey, audience: "owner", listingVisual: match.slot };
  }
  if (resource) {
    if (Number(resource.verse_id) !== verseId || resource.deleted_at || resource.status !== "active" || resource.moderation_status !== "clean") return null;
    if (!(await listingAllowed(verseId, null, db))) return null;
    return { bucket, object_key: objectKey, audience: "owner", listingVisual: match.slot };
  }
  return null;
}

/**
 * A Verse Resource read through /verses/:id/resources/:rid/content that is a current picture of THAT Verse, for a
 * signed-in viewer the Resource permissions refused. The row is the Resource row already loaded by the route.
 */
export async function isListingVisualResource({ verseId, row, viewerId }, deps = {}) {
  const db = deps.supabase || supabase;
  if (!viewerId || !row?.id) return false;
  if (Number(row.verse_id) !== Number(verseId) || row.deleted_at || row.status !== "active" || row.moderation_status !== "clean") return false;
  const id = String(row.id).toLowerCase();
  const match = await currentVisual(Number(verseId), db, (v) => (v.resourceId === id && v.verseId === Number(verseId))
    || (v.bucket && v.bucket === row.storage_bucket && v.objectKey === row.storage_object_key));
  if (!match) return false;
  return listingAllowed(Number(verseId), null, db);
}

/** The viewer a link preview stands in for (2.2.19k S7): its caller proved the Verse may be shown. */
export const LINK_PREVIEW_VIEWER = "link-preview";

/**
 * 2.2.19k S7: the storage target of a Verse's current picture in `slot` (hero, background or banner) for a link
 * preview whose authority the caller has proved (a publicly previewable Verse, or a live invite). The object rules are
 * a signed-in viewer's (S4): one of the Verse's current pictures, servable, and the listing rule. Null otherwise.
 */
export async function listingVisualTarget(verseId, slot, deps = {}) {
  const db = deps.supabase || supabase;
  const id = Number(verseId);
  if (!Number.isSafeInteger(id) || id <= 0 || !LISTING_SLOTS.includes(slot)) return null;
  const verse = await loadVerseVisuals(id, db);
  const match = verse?.visuals.find((v) => v.slot === slot);
  if (!match) return null;
  if (match.objectKey) {
    const object = await admitListingVisualObject({ bucket: match.bucket, objectKey: match.objectKey, viewerId: LINK_PREVIEW_VIEWER }, deps);
    return object ? { bucket: match.bucket, objectKey: match.objectKey, mimeType: null } : null;
  }
  if (match.verseId !== id) return null;
  const { data: row, error } = await db.from("verse_resources")
    .select("id, verse_id, status, moderation_status, deleted_at, storage_bucket, storage_object_key, mime_type")
    .eq("id", match.resourceId).maybeSingle();
  if (error || !row?.storage_bucket || !row?.storage_object_key) return null;
  if (!(await isListingVisualResource({ verseId: id, row, viewerId: LINK_PREVIEW_VIEWER }, deps))) return null;
  return { bucket: row.storage_bucket, objectKey: row.storage_object_key, mimeType: row.mime_type || null };
}

/** Forget a Verse's cached pictures (its visuals changed). */
export function forgetListingVisuals(verseId) {
  cache.delete(Number(verseId));
}

// ── Dead references (S4): a card never requests a picture that cannot be served to anyone ────────────────────────
// A Resource refused by the image check stays `removed` with its pending marker, a deleted object stays named in the
// Verse's config, and an object with no row is never served. Such a URL is sent as null instead.
const PICTURE_FIELDS = Object.freeze(["heroImageUrl", "backgroundImageUrl", "browseAnimationUrl"]);

/** The subset of `urls` whose object is gone, refused, unscreened or unknown. Fails open (empty) on a read error. */
export async function deadVisualUrls(urls, deps = {}) {
  const db = deps.supabase || supabase;
  const decoded = new Map();
  for (const url of new Set((urls || []).filter(Boolean).map(String))) {
    const d = decodeVisualUrl(url);
    if (d) decoded.set(url, d);
  }
  if (!decoded.size) return new Set();
  try {
    const keys = [...new Set([...decoded.values()].filter((d) => d.objectKey).map((d) => d.objectKey))];
    const ids = [...new Set([...decoded.values()].filter((d) => d.resourceId).map((d) => d.resourceId))];
    const chunk = (list) => Array.from({ length: Math.ceil(list.length / 100) }, (_, i) => list.slice(i * 100, i * 100 + 100));
    const resourcesByKey = new Map();
    const resourcesById = new Map();
    const ownedByKey = new Map();
    for (const part of chunk(keys)) {
      const [{ data: rs, error: re }, { data: os, error: oe }] = await Promise.all([
        db.from("verse_resources").select("id, storage_bucket, storage_object_key, status, moderation_status, deleted_at").in("storage_object_key", part),
        db.from("owned_media_objects").select("bucket, object_key, deleted_at").in("object_key", part),
      ]);
      if (re || oe) throw re || oe;
      for (const r of rs || []) resourcesByKey.set(`${r.storage_bucket}/${r.storage_object_key}`, r);
      for (const o of os || []) ownedByKey.set(`${o.bucket}/${o.object_key}`, o);
    }
    for (const part of chunk(ids)) {
      const { data: rs, error } = await db.from("verse_resources").select("id, status, moderation_status, deleted_at").in("id", part);
      if (error) throw error;
      for (const r of rs || []) resourcesById.set(String(r.id).toLowerCase(), r);
    }
    const servable = (r) => r && !r.deleted_at && r.status === "active" && r.moderation_status === "clean";
    const dead = new Set();
    for (const [url, d] of decoded) {
      if (d.resourceId) { if (!servable(resourcesById.get(d.resourceId))) dead.add(url); continue; }
      const key = `${d.bucket}/${d.objectKey}`;
      const resource = resourcesByKey.get(key);
      if (resource) { if (!servable(resource)) dead.add(url); continue; }
      const owned = ownedByKey.get(key);
      if (!owned || owned.deleted_at) dead.add(url);
    }
    return dead;
  } catch (err) {
    logger.warn({ err: { code: err?.code, message: err?.message }, where: "verseListingVisuals.dead" }, "Picture states unavailable");
    return new Set();
  }
}

/** Listing rows (discover, hub) with every dead picture URL replaced by null. Returns new row objects. */
export async function withoutDeadListingVisuals(rows, deps = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const urls = [];
  for (const row of list) {
    for (const field of PICTURE_FIELDS) { urls.push(row?.showcase?.[field]); urls.push(row?.[field]); }
    if (row?.hero_type === "image") urls.push(row.hero_value);
  }
  const dead = await deadVisualUrls(urls, deps);
  if (!dead.size) return list;
  return list.map((row) => {
    if (!row || typeof row !== "object") return row;
    const showcaseDead = row.showcase && typeof row.showcase === "object"
      ? PICTURE_FIELDS.filter((field) => dead.has(String(row.showcase[field] || ""))) : [];
    const topDead = PICTURE_FIELDS.filter((field) => dead.has(String(row[field] || "")));
    const heroDead = row.hero_type === "image" && dead.has(String(row.hero_value || ""));
    if (!showcaseDead.length && !topDead.length && !heroDead) return row;
    const next = { ...row };
    if (showcaseDead.length) next.showcase = { ...row.showcase, ...Object.fromEntries(showcaseDead.map((field) => [field, null])) };
    for (const field of topDead) next[field] = null;
    if (heroDead) next.hero_value = null;
    return next;
  });
}

/**
 * REFINEMENT List 03 part 4 (item 8): the Verses section's membership payloads (GET /overview/poll) with every dead
 * picture replaced by null. Live, 22 Nov: Verse 328's banner (browseAnimationUrl) is a Resource that moderation
 * removed; the bytes are kept, so the gateway answered 404 every time the iPhone's Verses section rendered it (10 a
 * day). The cards already drop such pictures (withoutDeadListingVisuals); these payloads did not. Only user-created
 * Verses are checked (a predefined Verse's art is operator media, not an owned object or a Resource). The banner
 * falls back exactly as an absent one does: carouselBackground becomes the Verse's own hero, else black.
 */
export async function withoutDeadMembershipVisuals(payloads, deps = {}) {
  const list = Array.isArray(payloads) ? payloads : [];
  const FIELDS = ["heroImageUrl", "backgroundImageUrl", "browseAnimationUrl", "panelHeroUrl"];
  const checked = (p) => p && typeof p === "object" && p.available !== false && p.isPredefined !== true && p.identity && typeof p.identity === "object";
  const urls = [];
  for (const p of list) if (checked(p)) { for (const f of FIELDS) urls.push(p.identity[f]); urls.push(p.identity.carouselBackground?.src); }
  const dead = await deadVisualUrls(urls, deps);
  if (!dead.size) return list;
  return list.map((p) => {
    if (!checked(p)) return p;
    const deadFields = FIELDS.filter((f) => p.identity[f] && dead.has(String(p.identity[f])));
    const carouselDead = p.identity.carouselBackground?.src && dead.has(String(p.identity.carouselBackground.src));
    if (!deadFields.length && !carouselDead) return p;
    const identity = { ...p.identity };
    for (const f of deadFields) identity[f] = null;
    if (carouselDead || deadFields.includes("browseAnimationUrl")) {
      const hero = identity.panelHeroUrl || null;
      identity.carouselBackground = { ...(p.identity.carouselBackground || {}),
        kind: identity.browseAnimationUrl ? "banner" : hero ? "hero" : "black", src: identity.browseAnimationUrl || hero || null };
    }
    return { ...p, identity };
  });
}
