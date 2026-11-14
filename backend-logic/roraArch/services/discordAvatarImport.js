/**
 * Release 2.2.18a (owner, 14 Nov 2026: "could you do the import if I approved it"): the Discord picture on the
 * connector card, imported through media admission like any other upload.
 *
 * After a Discord link or import writes the connector row (and when a sign-in brings a new avatar hash), the API
 * fetches the person's current Discord avatar from Discord's CDN (fixed host, the id and hash validated, no
 * redirects, at most 2 MB, 8 s), stages it as the person's own upload (layer 1: known-content and child-safety
 * matching, before anything is stored; refused or held there exactly as any upload), and admits it as subject
 * `connector_avatar` (migration 54) exactly as Main's profile picture is admitted (layer 2: SafeSearch under the
 * 8 Nov rule; released by the database, never a person's queue). The database installs
 * { url, avatarHash, importedAt } at the connector row's metadata.identity.avatarMedia; the card shows it only while
 * the hash is the identity's current one (connectorContract importedAvatarUrl), and it is served only as the
 * person's Linked accounts setting allows (authorize_owned_media_v4, migration 54).
 *
 * Best-effort: a link or sign-in never waits for or fails on it. Before migration 54 the admission write is refused
 * and the card keeps the Discord mark.
 */
import { uploadToBucket } from "../../shared/mediaUpload.js";
import { admissionObjectFromUpload, assertMediaAdmissionReady, buildMediaAdmission, logAdmission } from "../../shared/mediaAdmission.js";
import { requestMediaWorkerDispatch } from "../../shared/mediaWorkerDispatch.js";
import { classifyMediaValue } from "../../mediaArch/mediaProjection.js";
import { MEDIA_CLASS } from "../../mediaArch/mediaContract.js";
import { admitSlotMedia, latestAdmission } from "../models/mediaAdmissionModel.js";
import { noteMediaAdmissionPending } from "./mediaReleaseDrainer.js";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

export const CONNECTOR_AVATAR_SUBJECT = "connector_avatar";
export const DISCORD_AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const SNOWFLAKE = /^\d{5,25}$/;
const AVATAR_HASH = /^(?:a_)?[0-9a-f]{32}$/;
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

export const connectorAvatarSubjectId = (connectorId) => `${Number(connectorId)}:avatarMedia`;

/**
 * Release 2.2.19 (owner item 16): the installed picture is servable only as a Rora media reference the database binds
 * to its object (media_value_references_v1): the API's own /media/owned/<id>, or the upload's registered gateway alias.
 * 2.2.18a stored a canonicalised storage URL instead, which in production is the internal storage gateway: the database
 * could not bind it, so another person's read answered 404 and /connectors exposed an internal host. Such a value is
 * not current: the picture is imported again (same admission path).
 */
export function servableAvatarReference(url) {
  const value = typeof url === "string" ? url.trim() : "";
  if (!value) return false;
  if (/^\/media\/owned\/[0-9a-f-]{36}$/.test(value)) return true;
  try { return classifyMediaValue(value).class === MEDIA_CLASS.RORA_MEDIA_REFERENCE; } catch { return false; }
}

/** True when this Discord identity has a current avatar hash whose installed picture is missing or not servable. */
export function discordAvatarNeedsImport(identity) {
  if (!identity || !identity.avatarHash) return false;
  const media = identity.avatarMedia;
  return !(media?.avatarHash === identity.avatarHash && servableAvatarReference(media?.url));
}

/** Discord's CDN address for this avatar, or null when the id or hash is not one Discord would issue. Pure. */
export function discordAvatarUrl(externalId, avatarHash) {
  const id = String(externalId || "");
  const hash = String(avatarHash || "");
  if (!SNOWFLAKE.test(id) || !AVATAR_HASH.test(hash)) return null;
  // A static PNG even for an animated avatar (Discord serves the first frame), 256 px.
  return `https://cdn.discordapp.com/avatars/${id}/${hash}.png?size=256`;
}

export function connectorAvatarTarget(connectorId, value) {
  return { table: "user_connectors", key: { id: Number(connectorId) }, path: ["identity", "avatarMedia"], value };
}

async function fetchAvatarBytes(url, { fetchImpl = fetch, timeoutMs = 8000 } = {}) {
  const response = await fetchImpl(url, { redirect: "error", signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw Object.assign(new Error("discord_avatar_unavailable"), { code: "discord_avatar_unavailable", status: response.status });
  const type = String(response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!IMAGE_TYPES.has(type)) throw Object.assign(new Error("discord_avatar_not_an_image"), { code: "discord_avatar_not_an_image" });
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > DISCORD_AVATAR_MAX_BYTES) throw Object.assign(new Error("discord_avatar_too_large"), { code: "discord_avatar_too_large" });
  const buffer = Buffer.from(await response.arrayBuffer());
  if (!buffer.length || buffer.length > DISCORD_AVATAR_MAX_BYTES) throw Object.assign(new Error("discord_avatar_too_large"), { code: "discord_avatar_too_large" });
  return { buffer, mime: type };
}

/**
 * Import the avatar of this Discord connector row, if it needs one. `connector` is the row
 * ({ id, user_id, metadata }); returns "admitted" | "current" | "pending" | "no_avatar" | "failed:<code>". Never throws.
 */
export async function importDiscordAvatar(connector, deps = {}) {
  const {
    db = supabase, fetchImpl = fetch, upload = uploadToBucket, admit = admitSlotMedia, latest = latestAdmission,
    ready = assertMediaAdmissionReady, dispatch = requestMediaWorkerDispatch, notePending = noteMediaAdmissionPending, log = logger,
  } = deps;
  try {
    const userId = Number(connector?.user_id);
    const connectorId = Number(connector?.id);
    const identity = connector?.metadata?.identity || {};
    const url = discordAvatarUrl(identity.externalId, identity.avatarHash);
    if (!Number.isSafeInteger(userId) || !Number.isSafeInteger(connectorId) || !url) return "no_avatar";
    if (!discordAvatarNeedsImport(identity)) return "current";
    const open = await latest(CONNECTOR_AVATAR_SUBJECT, connectorAvatarSubjectId(connectorId), { db });
    if (open && ["checking", "awaiting_review"].includes(open.state) && open.pending_target?.value?.avatarHash === identity.avatarHash) return "pending";
    const mode = await ready({ surface: "slot" });
    const { buffer, mime } = await fetchAvatarBytes(url, { fetchImpl });
    const uploaded = await upload({
      file: { buffer, mimetype: mime, originalname: `discord-avatar.${mime.split("/")[1] === "jpeg" ? "jpg" : mime.split("/")[1]}`, size: buffer.length },
      folder: `users/${userId}/connectors/discord`,
      ownerId: userId,
    });
    const object = admissionObjectFromUpload(uploaded);
    const admission = buildMediaAdmission({ objects: [object], mode });
    // The upload's own reference (its registered gateway alias, else /media/owned/<id>), exactly as Main's profile
    // picture stores it: the database binds that to the object; a canonicalised storage URL it could not.
    const value = { url: uploaded.publicUrl, avatarHash: identity.avatarHash, importedAt: new Date().toISOString() };
    await admit({
      subjectType: CONNECTOR_AVATAR_SUBJECT,
      subjectId: connectorAvatarSubjectId(connectorId),
      ownerUserId: userId,
      admission,
      pendingTarget: connectorAvatarTarget(connectorId, value),
    }, { db });
    logAdmission({ surface: "connector_avatar", objects: [object], outcome: "admitted", held: true });
    dispatch();
    notePending();
    return "admitted";
  } catch (error) {
    const code = /^[a-z0-9_]{1,80}$/i.test(String(error?.code || "")) ? String(error.code) : "discord_avatar_import_failed";
    log.warn({ context: "discordAvatarImport", code }, "Discord picture not imported; the card keeps the Discord mark");
    return `failed:${code}`;
  }
}

/** The Discord connector row of this account (after a write), then its import; fire-and-forget for callers. */
export function importDiscordAvatarForUser(userId, deps = {}) {
  const db = deps.db || supabase;
  return Promise.resolve()
    .then(async () => {
      const { data, error } = await db.from("user_connectors").select("id, user_id, metadata, status")
        .eq("user_id", Number(userId)).eq("connector_type", "social").eq("connector_key", "discord").maybeSingle();
      if (error || !data || data.status !== "linked") return "no_connector";
      return importDiscordAvatar(data, deps);
    })
    .catch(() => "failed:lookup");
}
