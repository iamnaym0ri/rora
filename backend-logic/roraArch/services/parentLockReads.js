/**
 * PS-AGE-API-904: a linked parent's settings, read by the teen's own settings
 * save (settingsService.updateSettings) and by the minor-mode rules.
 * Deliberately small (the database client only), so the settings service
 * gains no other dependency. Controls exist only while a link is active.
 */
import { supabase } from "../../shared/db.js";

const oneRow = (data) => (data && typeof data === "object" && !Array.isArray(data) ? data : null);
const missingTable = (error) => ["42P01", "PGRST205"].includes(String(error?.code || ""));

async function controlsFor(userId, db) {
  const { data, error } = await db.from("parent_link_controls").select("settings_locks").eq("teen_user_id", Number(userId)).maybeSingle();
  if (error) { if (missingTable(error)) return {}; throw error; }
  return oneRow(data)?.settings_locks || {};
}
/** Every value the linked parent set, as flat paths (settings and minor-mode rules); {} without an active link. */
export async function parentLocksFor(userId, { db = supabase } = {}) {
  return { ...(await controlsFor(userId, db)) };
}
/** parentLocksFor for many accounts at once (discovery filters): Map id → flat locks; an account without a link is absent. */
export async function parentLocksForMany(userIds, { db = supabase } = {}) {
  const ids = [...new Set((userIds || []).map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))];
  const out = new Map();
  if (!ids.length) return out;
  const { data, error } = await db.from("parent_link_controls").select("teen_user_id, settings_locks").in("teen_user_id", ids);
  if (error) { if (missingTable(error)) return out; throw error; }
  for (const row of Array.isArray(data) ? data : []) out.set(Number(row.teen_user_id), row.settings_locks || {});
  return out;
}
/** The parent's setting values, as flat paths ("privacy.directMessagePolicy" → value). Minor-mode rules excluded. */
export async function settingsLocksFor(userId, { db = supabase } = {}) {
  return Object.fromEntries(Object.entries(await controlsFor(userId, db)).filter(([path]) => !path.startsWith("minorMode.")));
}
/** The parent's choices for Rora's server-side 16-17 rules ({} = the defaults apply), for the minor-mode consumers. */
export async function minorModeRulesFor(userId, { db = supabase } = {}) {
  return Object.fromEntries(Object.entries(await controlsFor(userId, db)).filter(([path]) => path.startsWith("minorMode.")).map(([path, v]) => [path.slice(10), v]));
}
const valueAt = (doc, path) => path.split(".").reduce((v, k) => (v && typeof v === "object" && Object.prototype.hasOwnProperty.call(v, k) ? v[k] : undefined), doc);
/** 409 body when the teen's patch would change a value the parent set; null otherwise. */
export function lockRefusal(patch, locks) {
  for (const [path, lockedTo] of Object.entries(locks)) {
    const sent = valueAt(patch, path);
    if (sent !== undefined && sent !== lockedTo) {
      return { ok: false, code: "setting_locked_by_parent", key: path, lockedTo, message: "Your linked parent set this setting." };
    }
  }
  return null;
}
/** Write the parent's values into a settings document (in place). */
export function imposeLocks(doc, locks) {
  for (const [path, value] of Object.entries(locks)) {
    const keys = path.split(".");
    let node = doc;
    for (const k of keys.slice(0, -1)) { if (!node[k] || typeof node[k] !== "object") node[k] = {}; node = node[k]; }
    node[keys.at(-1)] = value;
  }
  return doc;
}
