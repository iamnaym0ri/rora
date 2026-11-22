// Channel Hub member profile — picture descriptors.
//
// PURE. New writes store a Resource Core descriptor in `profiledata.pfp` /
// `.banner`. Historical URL strings remain a read-only compatibility lane.
//
// What a descriptor deliberately does NOT contain: a storage bucket, an object
// key, a path fragment, a service role, or anything the viewer may not see. The
// Historical projections use a one-way `mediaRef` purely for client-side
// identity and cache keying; it cannot be turned back into a location.
//
// Resource rows and ephemeral access are resolved asynchronously by
// profileResourceAuthority. This file never interprets bucket/object metadata.

import { normalizeChannelHubAccountUrl } from "../../schemas/channelHubAccountUrlPolicy.js";
import { isPlaceholderPicture } from "../../../roraArch/contracts/profileDefaults.js";
import { projectMediaUrl } from "../../../mediaArch/mediaProjection.js";
import { MEDIA_AVAILABILITY } from "./profileContract.js";

export const PROFILE_MEDIA_RENDITIONS = Object.freeze({
  AVATAR: "avatar.sq",
  BANNER: "banner.wide",
});

const RESOURCE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Stable, non-reversible 64-bit-ish fingerprint (two independent djb2 rounds).
// Same input → same ref, so the client can tell "this is still the same
// picture" across projections without ever seeing the location.
function fingerprint(value) {
  let h1 = 5381;
  let h2 = 52711;
  const text = String(value);
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    h1 = ((h1 << 5) + h1 + code) >>> 0;
    h2 = ((h2 << 5) + h2 ^ code) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

function normalizeFocalPoint(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const { x, y } = input;
  // Strict: a persisted or submitted point outside 0–1, non-numeric, or
  // structurally malformed is REJECTED (dropped), never clamped into range.
  if (typeof x !== "number" || typeof y !== "number") return null;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  return { x, y };
}

/**
 * Map one historical picture value to a viewer-safe descriptor.
 *
 * @param {string|null|undefined} storedValue  raw `profiledata.pfp` / `.banner`
 * @param {object} options
 * @param {string} options.rendition           sanctioned rendition key
 * @param {boolean} [options.withheld]         moderation withheld this field
 * @param {object|null} [options.focalPoint]   persisted focal point, if any
 * @returns {{availability: string, descriptor: object|null}}
 */
export function toProfileMediaDescriptor(storedValue, { rendition, withheld = false, focalPoint = null } = {}) {
  // Withheld outranks everything: no descriptor, no location, no reason.
  if (withheld) {
    return { availability: MEDIA_AVAILABILITY.UNAVAILABLE, descriptor: null };
  }

  // List 03 part 2: a stored placeholder is no picture: ABSENT, so the client draws its own default.
  if (typeof storedValue !== "string" || !storedValue.trim() || isPlaceholderPicture(storedValue)) {
    return { availability: MEDIA_AVAILABILITY.ABSENT, descriptor: null };
  }

  // The URL policy is the existing authority. `null` means the stored string
  // failed it — an unmappable legacy value projects as ABSENT and the original
  // string is never re-exported in any form (blueprint §11).
  const safe = normalizeChannelHubAccountUrl(storedValue, { allowRelative: true });
  if (safe === null || !safe) {
    return { availability: MEDIA_AVAILABILITY.ABSENT, descriptor: null };
  }

  const point = normalizeFocalPoint(focalPoint);
  return {
    availability: MEDIA_AVAILABILITY.AVAILABLE,
    descriptor: {
      mediaRef: fingerprint(safe),
      rendition,
      // Stored legacy references stay untouched. The canonical media gateway
      // resolves proven Rora Storage objects and enforces current byte access.
      // Keep the original fingerprint stable across presentation-origin changes.
      src: projectMediaUrl(safe),
      ...(point ? { focalPoint: point } : {}),
    },
  };
}

/** Stable, URL-free descriptor accepted for all new profile writes. */
export function parseStoredProfileResourceDescriptor(storedValue, { rendition } = {}) {
  if (!storedValue || typeof storedValue !== "object" || Array.isArray(storedValue)) return null;
  const resourceId = typeof storedValue.resourceId === "string" ? storedValue.resourceId.trim() : "";
  const renditionKey = typeof storedValue.renditionKey === "string" ? storedValue.renditionKey.trim() : "";
  if (!RESOURCE_ID.test(resourceId) || renditionKey !== rendition) return null;
  const point = normalizeFocalPoint(storedValue.focalPoint);
  return {
    resourceId: resourceId.toLowerCase(),
    renditionKey,
    ...(point ? { focalPoint: point } : {}),
  };
}

export function resourceMediaAccessPath({ verseId, resourceId, renditionKey }) {
  return `/verses/${encodeURIComponent(verseId)}/resources/${encodeURIComponent(resourceId)}`
    + `/renditions/${encodeURIComponent(renditionKey)}`;
}

/**
 * Compatibility projection for older consumers that still accept an image
 * `src` string. Resource descriptors become the authenticated rendition gate;
 * historical strings pass only the established URL policy. This is never a
 * persistence transform.
 */
export function projectStoredProfileMediaForCompatibility(storedValue, { verseId, rendition } = {}) {
  const descriptor = parseStoredProfileResourceDescriptor(storedValue, { rendition });
  if (descriptor) return resourceMediaAccessPath({ verseId, ...descriptor });
  if (typeof storedValue !== "string" || isPlaceholderPicture(storedValue)) return null;
  return normalizeChannelHubAccountUrl(storedValue, { allowRelative: true }) || null;
}

/**
 * The bounded avatar identity a ROSTER row may carry.
 *
 * Resource-backed media keeps its authenticated rendition gate. Historical
 * inherited profile URLs use the same bounded, viewer-safe descriptor already
 * used by the individual profile projection. This compatibility lane matters
 * because a new subaccount snapshots the member's main-account picture before
 * they have chosen a recipe-specific replacement.
 *
 * What does cross is the same-origin authenticated rendition gate. This is a
 * PURE transform of the subaccount row the roster query already loaded — it
 * resolves no Resource, opens no storage, and issues no query, so a page of N
 * members costs exactly what it cost before this field existed. Resource Core
 * still authorises every byte at request time; a moderated, removed, or foreign
 * resource fails there and the consumer falls back to initials.
 *
 * Returns `null` for absent, unmappable, or withheld media. The caller decides
 * what that means — `absent` and `unavailable` are its semantics to keep, not
 * this function's to invent.
 */
export function toRosterMediaDescriptor(storedValue, { verseId, rendition } = {}) {
  const resource = parseStoredProfileResourceDescriptor(storedValue, { rendition });
  if (resource) {
    return {
      resourceId: resource.resourceId,
      renditionKey: resource.renditionKey,
      src: resourceMediaAccessPath({ verseId, ...resource }),
      ...(resource.focalPoint ? { focalPoint: resource.focalPoint } : {}),
    };
  }
  const historical = toProfileMediaDescriptor(storedValue, { rendition });
  if (historical.availability !== MEDIA_AVAILABILITY.AVAILABLE || !historical.descriptor?.src) return null;
  const src = historical.descriptor.src;
  if (src.startsWith("/") && !src.startsWith("//")) return historical.descriptor;
  try {
    const parsed = new URL(src);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password
      ? historical.descriptor
      : null;
  } catch {
    return null;
  }
}

export function hasMappableStoredProfileMedia(storedValue, { rendition } = {}) {
  if (parseStoredProfileResourceDescriptor(storedValue, { rendition })) return true;
  return typeof storedValue === "string" && !isPlaceholderPicture(storedValue)
    && !!normalizeChannelHubAccountUrl(storedValue, { allowRelative: true });
}

export function projectProfileDocumentMediaForCompatibility(document, verseId) {
  if (!document || typeof document !== "object" || Array.isArray(document)) return {};
  const projected = { ...document };
  if (Object.prototype.hasOwnProperty.call(projected, "pfp")) {
    projected.pfp = projectStoredProfileMediaForCompatibility(projected.pfp, {
      verseId,
      rendition: PROFILE_MEDIA_RENDITIONS.AVATAR,
    });
  }
  if (Object.prototype.hasOwnProperty.call(projected, "banner")) {
    projected.banner = projectStoredProfileMediaForCompatibility(projected.banner, {
      verseId,
      rendition: PROFILE_MEDIA_RENDITIONS.BANNER,
    });
  }
  return projected;
}

export const __testables = { fingerprint, normalizeFocalPoint, RESOURCE_ID };
