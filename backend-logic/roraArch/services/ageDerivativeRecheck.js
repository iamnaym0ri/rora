// AGE DERIVATIVE RECHECK — keeps `age_band` and `is_minor` true as time passes.
//
// With a readable birthday the protections are computed from the date on
// every check, so a seventeen-year-old stops being protected on their
// eighteenth birthday without anyone doing anything. Once only the sealed
// birthday remains, the database holds the derivatives computed when the date
// was last sealed; nothing in the database knows when they expire, and nothing
// may: storing a transition date would store the birthday. This job opens the
// birthdays that can have changed band and writes new derivatives together
// with a freshly sealed copy of the same date — the only shape the database
// accepts for a derivative change (age_derivatives_guard) and one that the
// privacy trigger does not treat as a correction.
//
//   minors          every run (their protections end on an 18th birthday)
//   adults          one seventh per day by id (bands only; nothing enforced)
//   readable dates  refreshed when stale, without opening anything
//
// Every write is a compare-and-set on the envelope it read. No date is logged.

import { supabase } from "../../shared/db.js";
import { FAMILIES, protectedDataReady } from "../../shared/protectedData.js";
import { logger } from "../../shared/logger.js";
import { ageDerivatives, openBirthday, protectedFieldsMode, sealBirthday } from "../contracts/protectedFields.js";

const PAGE = 500;

/**
 * Decide, for one row, what (if anything) to write. Pure: the caller does I/O.
 * Returns null when the stored derivatives are still right.
 */
export function planRecheck(row, { now = new Date(), env = process.env } = {}) {
  if (!row) return null;
  if (row.birth_date) {
    const date = String(row.birth_date).slice(0, 10);
    const d = ageDerivatives(date, now);
    if (d.ageBand === row.age_band && d.isMinor === row.is_minor) return null;
    // The database recomputes from the readable date on any derivative write.
    return { kind: "refresh_readable", patch: { age_band: d.ageBand, is_minor: d.isMinor } };
  }
  if (!row.birth_date_enc) return null;
  const date = openBirthday({ id: row.id, sealed: row.birth_date_enc, env });
  const d = ageDerivatives(date, now);
  if (d.ageBand === row.age_band && d.isMinor === row.is_minor) return null;
  return {
    kind: d.isMinor === false && row.is_minor === true ? "minor_to_adult" : "band_change",
    patch: { birth_date_enc: sealBirthday({ id: row.id, birthDate: date, env }), age_band: d.ageBand, is_minor: d.isMinor },
  };
}

/** Which adults a run visits: one seventh of ids per UTC day. */
export function adultPartition(now = new Date(), partitions = 7) {
  return Math.floor(now.getTime() / 86_400_000) % partitions;
}

async function pages(client, build) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build().order("id", { ascending: true }).range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < PAGE) return rows;
  }
}

export async function runAgeDerivativeRecheck({ client = supabase, now = new Date(), partitions = 7, env = process.env } = {}) {
  const mode = protectedFieldsMode(env);
  if (mode === "off") return { skipped: "protected_fields_off", checked: 0, changed: 0, failed: 0 };
  if (!protectedDataReady([FAMILIES.DATA], env)) return { skipped: "data_key_unavailable", checked: 0, changed: 0, failed: 0 };
  const columns = "id, birth_date, birth_date_enc, age_band, is_minor";
  const minors = await pages(client, () => client.from("rora").select(columns).eq("is_minor", true));
  const partition = adultPartition(now, partitions);
  const adults = (await pages(client, () => client.from("rora").select(columns).eq("is_minor", false)))
    .filter((row) => Number(row.id) % partitions === partition);
  const stats = { checked: 0, changed: 0, minorToAdult: 0, raced: 0, failed: 0, partition };
  for (const row of [...minors, ...adults]) {
    stats.checked += 1;
    try {
      const plan = planRecheck(row, { now, env });
      if (!plan) continue;
      let query = client.from("rora").update(plan.patch).eq("id", row.id).select("id");
      // Compare-and-set on what was read: a concurrent correction wins.
      query = row.birth_date ? query.eq("birth_date", row.birth_date) : query.eq("birth_date_enc", row.birth_date_enc).is("birth_date", null);
      const { data, error } = await query;
      if (error) throw error;
      if (!data?.length) { stats.raced += 1; continue; }
      stats.changed += 1;
      if (plan.kind === "minor_to_adult") stats.minorToAdult += 1;
    } catch (error) {
      stats.failed += 1;
      logger.error({ userId: row.id, code: error?.code || "age_recheck_failed", context: "ageDerivativeRecheck" }, "Age derivative recheck failed for one account");
    }
  }
  logger.info({ ...stats, context: "ageDerivativeRecheck" }, "Age derivative recheck completed");
  return stats;
}
