/**
 * Release 2.2.19 (owner item 8): the tracker snapshot a share reads is the one the tracker serves.
 *
 * Since the tracker moved to verse_tracker_snapshots, acc_settings.aesthetic_tracker is a frozen legacy copy (it stopped
 * being the write target; trackerSnapshotContract.js). Both share readers (the DM share and the public share page) read
 * only that copy, so a share said "Still forming" while the sender's tracker said formed. They now read the row, through
 * the same public projection the tracker's GET serves (verseService trackerSnapshotFromRow), and fall back to the legacy
 * copy only when a persona has no row.
 */
import * as verseModel from "../verseModel.js";
import { publicTrackerSnapshot } from "../trackerCoreLongTerm.js";

export function trackerVerseTypeOf(versetype) {
  return String(versetype || "aesthetics").trim().toLowerCase() || "aesthetics";
}

/** The served snapshot of one persona (null when it has neither a row nor a legacy copy). Throws on a read error. */
export async function servedTrackerSnapshot({ subaccountId, verseType = "aesthetics", accSettings = null }, deps = {}) {
  const read = deps.readTrackerSnapshot || verseModel.readTrackerSnapshot;
  const row = await read({ subaccountId: Number(subaccountId), verseType: trackerVerseTypeOf(verseType) });
  if (row?.payload && typeof row.payload === "object" && !Array.isArray(row.payload)) {
    return publicTrackerSnapshot({ ...row.payload, revision: row.revision });
  }
  const acc = accSettings && typeof accSettings === "object" ? accSettings : {};
  const legacy = acc.aesthetic_tracker || acc.aestheticTracker || null;
  return legacy && typeof legacy === "object" ? legacy : null;
}
