/**
 * Release 2.2.19 (owner, 14 Nov 2026: "if they switch off it simply stays there, no new data collected or used ...
 * personalization drops"): whether this account's own learned taste may order what it sees (the Verse "for you" feed,
 * the Aesthetic discovery suggestions and the explore taste row).
 *
 * Two answers have to agree: the minor-mode rule (a 16-17 account gets no personalised ordering unless a linked parent
 * allowed it; minorModeRules) and the person's own Data & Learning switches (Personalization and Taste Learning). Before,
 * only the first was read, so an adult who switched learning off still had a feed ranked by the taste it had learned.
 * The learned data stays either way (it is kept until a reset or account deletion); this only decides whether it is
 * used. Unreadable settings: not personalised (never the reverse).
 */
import { getSettingsRow } from "../models/settingsModel.js";
import { minorModeOrDefault } from "./minorModeRules.js";

export const ORDERING_OFF = Object.freeze({ MINOR_MODE: "off_minor_mode", SETTINGS: "off_by_settings", UNREADABLE: "off_settings_unreadable" });

/** The person's switches allow using their learned taste (pure). */
export function settingsAllowOrdering(settings) {
  const data = settings?.verseSystem?.data || {};
  return data.allowPersonalization !== false && data.allowTasteLearning !== false;
}

/** `{ personalization, reason }` for this account; reason is null when personalised. */
export async function personalOrderingFor(userId, { rules = null, readSettings = getSettingsRow } = {}) {
  const r = rules || await minorModeOrDefault(userId);
  if (!r?.personalization) return { personalization: false, reason: ORDERING_OFF.MINOR_MODE };
  try {
    const row = await readSettings(userId);
    if (!settingsAllowOrdering(row?.settings)) return { personalization: false, reason: ORDERING_OFF.SETTINGS };
  } catch {
    return { personalization: false, reason: ORDERING_OFF.UNREADABLE };
  }
  return { personalization: true, reason: null };
}
