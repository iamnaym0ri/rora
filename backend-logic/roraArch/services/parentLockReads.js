/**
 * PS-AGE-API-904: a linked parent's privacy locks, read by the teen's own
 * settings save (settingsService.updateSettings). Deliberately small (the
 * database client only), so the settings service gains no other dependency.
 */
import { supabase } from "../../shared/db.js";

const oneRow = (data) => (data && typeof data === "object" && !Array.isArray(data) ? data : null);
const missingTable = (error) => ["42P01", "PGRST205"].includes(String(error?.code || ""));

/**
 * The teen's own settings save (settingsService.updateSettings): a patch that
 * would change a locked key answers 409 setting_locked_by_parent; every saved
 * document carries the locked values. No active link: nothing changes.
 */
export async function privacyLocksFor(userId, { db = supabase } = {}) {
  const { data, error } = await db.from("parent_link_controls").select("settings_locks").eq("teen_user_id", Number(userId)).maybeSingle();
  if (error) { if (missingTable(error)) return {}; throw error; }
  return oneRow(data)?.settings_locks?.privacy || {};
}
export function lockRefusal(patch, locks) {
  const privacy = patch?.privacy;
  if (!privacy || typeof privacy !== "object") return null;
  for (const [key, lockedTo] of Object.entries(locks)) {
    if (Object.prototype.hasOwnProperty.call(privacy, key) && privacy[key] !== lockedTo) {
      return { ok: false, code: "setting_locked_by_parent", key: `privacy.${key}`, lockedTo, message: "Your linked parent set this setting." };
    }
  }
  return null;
}

