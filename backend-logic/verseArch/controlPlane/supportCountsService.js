// SELF-VERSE REBUILD — PHASE 10B-A3 Task 5 / Task 7
// Owner: privilege portal admin surface
// Policy: Honest per-service verse counts for the Rora support catalog.
//   A single Supabase read of the `verses` table is aggregated in JS
//   against the catalog's `isActive` predicate so the admin snapshot
//   reflects truth, not declared possibility.
//
//   "Honest" rule: when the underlying verses table cannot be read,
//   counts come back marked `{ available: false, reason }` rather
//   than zero. Faked zeros would mask outages. Each service entry
//   exposes how the count was reached so Codex's admin UI can show
//   "—" with a tooltip when a count is unavailable.

import { supabase } from "../../shared/db.js";
import { listSupportServices, buildVerseSupportAttachment } from "./roraSupportCatalog.js";
import { loadSupportPolicy } from "./supportPolicyStore.js";
import { logger } from "../../shared/logger.js";

export async function getSupportServiceCounts() {
  const services = listSupportServices();
  const adminPolicy = await loadSupportPolicy();

  let rows = null;
  let readError = null;
  try {
    const { data, error } = await supabase
      .from("verses")
      .select("verse_id, visibility, governance, is_predefined, status")
      .neq("status", "deleted");
    if (error) throw error;
    rows = Array.isArray(data) ? data : [];
  } catch (err) {
    readError = err;
    logger.error({ err, context: "supportCounts" }, "Failed to read verses for support counts");
  }

  if (!rows) {
    const out = {};
    for (const s of services) {
      out[s.id] = {
        available: false,
        reason: `verses table read failed: ${readError?.message || "unknown"}`,
        totalVerses: null,
        attachedTotal: null,
        attachedSelfVerse: null,
        attachedPredefined: null,
      };
    }
    return { counts: out, available: false };
  }

  const totalVerses = rows.length;
  const totalSelfVerse = rows.filter((r) => r.is_predefined !== true).length;
  const totalPredefined = rows.filter((r) => r.is_predefined === true).length;

  const counts = {};
  for (const s of services) {
    let attachedTotal = 0;
    let attachedSelfVerse = 0;
    let attachedPredefined = 0;
    for (const verse of rows) {
      const att = buildVerseSupportAttachment(verse, { adminPolicy });
      const entry = att.services.find((x) => x.id === s.id);
      if (entry?.attached === true) {
        attachedTotal += 1;
        if (verse.is_predefined === true) attachedPredefined += 1;
        else attachedSelfVerse += 1;
      }
    }
    counts[s.id] = {
      available: true,
      totalVerses,
      totalSelfVerse,
      totalPredefined,
      attachedTotal,
      attachedSelfVerse,
      attachedPredefined,
    };
  }

  return { counts, available: true, totalVerses, totalSelfVerse, totalPredefined };
}
