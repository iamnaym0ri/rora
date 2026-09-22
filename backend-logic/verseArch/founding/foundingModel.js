/**
 * Founding marker storage (Track A / A2c, R1).
 *
 * Two statements, both narrow: read the founding fleet, and write one Verse's
 * marker. Nothing here reads or writes any other column, so setting a marker
 * cannot disturb a Verse's shape, configuration, ownership or lifecycle.
 *
 * `builder_config` is never in an update here, which is what keeps the
 * `verses_builder_config_freeze` trigger quiet on a canonical Verse.
 */
import { supabase } from "../../shared/db.js";

const TABLE = "verses";
const COLUMNS = "verse_id, slug, owner_user_id, founding_at";

/** The founding fleet, newest marker first. Bounded. */
export async function listFoundingVerses({ limit = 100 } = {}) {
  const { data, error } = await supabase
    .from(TABLE)
    .select(COLUMNS)
    .not("founding_at", "is", null)
    .order("founding_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data || [];
}

/**
 * Sets or clears one marker. `at` is an ISO string or null; it comes from the
 * server clock, never from a caller, so a marker cannot be backdated.
 * Returns the updated row, or null when no such Verse exists.
 */
export async function setFoundingAt({ verseId, at }) {
  const { data, error } = await supabase
    .from(TABLE)
    .update({ founding_at: at })
    .eq("verse_id", verseId)
    .select(COLUMNS)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export const foundingModel = Object.freeze({ listFoundingVerses, setFoundingAt });
