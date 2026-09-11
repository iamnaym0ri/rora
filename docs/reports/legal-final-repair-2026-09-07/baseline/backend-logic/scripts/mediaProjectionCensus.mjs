// RORA MEDIA GATEWAY — PROJECTION CENSUS
// ============================================================================
// Counts, over the live database, how every URL-bearing value classifies:
//
//   rora_storage           would be projected onto the Rora media origin
//   rora_media_reference   already projected
//   rora_backend_local     Rora's own /uploads fallback — deliberately left
//   external_provider      Pexels, Giphy, a default-avatar CDN — deliberately left
//   external_link          somebody's own link — deliberately left
//   UNRESOLVED             a Storage-shaped URL the resolver refuses
//
// Read-only. It writes nothing, and it never fetches any URL it finds — the
// classifier is a parser. Its purpose is to turn "legacy unresolved cases" from
// an estimate into a measured number, before and after the broad migration.
//
//   node --env-file=<env> scripts/mediaProjectionCensus.mjs [--json]
//
// The column list is the census from the self-hosted URL rewrite
// (STORAGE-URL-FINALIZATION-REPORT §2), which found 399 rows across 22 columns
// in 16 tables. Two of those columns are worker payloads and one is the raw
// session blob; they are included and reported separately, because they are NOT
// browser media contracts and must not be counted as migration debt.

import { supabase } from "../shared/db.js";
import { MEDIA_CLASS } from "../mediaArch/mediaContract.js";
import { classifyMediaValue } from "../mediaArch/mediaProjection.js";
import { resolveTrustedStorageUrl, trustedStorageOrigins } from "../mediaArch/mediaReference.js";

const BROWSER_COLUMNS = [
  ["friend_activity_events", "payload"],
  ["rora_posts", "media"],
  ["inbox_events", "actor_pfp"],
  ["verse_sub_accounts", "profiledata"],
  ["notifications", "pfp"],
  ["verse_activity_events", "payload"],
  ["verse_sub_accounts", "acc_settings"],
  ["saved_content", "author_pfp"],
  ["user_profiles", "profile_picture"],
  ["verse_aesthetics_seed", "image_url"],
  ["main_messages", "meta"],
  ["user_profiles", "banner_picture"],
  ["saved_content", "media_snapshot"],
  ["user_profiles", "background_image"],
  ["verse_boards", "cover_image_url"],
  ["dm_messages", "media_url"],
  ["main_messages", "attachments"],
  ["verse_aesthetics_seed", "meta"],
  ["verse_user_settings", "settings"],
];

// Present in the rewrite census but NOT browser media contracts.
const NON_BROWSER_COLUMNS = [
  ["verse_embedding_jobs", "payload"],
  ["self_verse_target_feature_jobs", "payload"],
  ["session", "sess"],
];

const PAGE = 1000;
const URL_RE = /https?:\/\/[^\s"'<>\\)\]}]+/g;

function harvest(value, out) {
  if (value == null) return;
  if (typeof value === "string") {
    for (const match of value.match(URL_RE) || []) out.push(match.replace(/[.,;:]+$/, ""));
    return;
  }
  if (typeof value !== "object") return;
  // Serialise once and scan: nested contracts hide URLs at depths no field list
  // enumerates, and the classifier is what decides which of them matter.
  for (const match of JSON.stringify(value).match(URL_RE) || []) {
    out.push(match.replace(/\\+$/, "").replace(/[.,;:]+$/, ""));
  }
}

async function censusColumn(table, column) {
  const tally = Object.fromEntries(Object.values(MEDIA_CLASS).map((k) => [k, 0]));
  tally.UNRESOLVED = 0;
  let rowsWithUrls = 0;
  let occurrences = 0;
  const distinct = new Set();
  const unresolvedSamples = new Set();

  let from = 0;
  for (;;) {
    const { data, error } = await supabase.from(table).select(column).range(from, from + PAGE - 1);
    if (error) return { table, column, error: error.message };
    if (!data || data.length === 0) break;
    for (const row of data) {
      const urls = [];
      harvest(row[column], urls);
      if (urls.length) rowsWithUrls += 1;
      for (const url of urls) {
        occurrences += 1;
        distinct.add(url);
        const { class: klass } = classifyMediaValue(url);
        // A Storage-shaped URL the resolver refused is the interesting residue:
        // it is Rora-looking but not provably Rora-owned, and it is exactly what
        // would remain un-migrated.
        if (klass === MEDIA_CLASS.EXTERNAL_LINK && url.includes("/storage/v1/object/") && !resolveTrustedStorageUrl(url)) {
          tally.UNRESOLVED += 1;
          if (unresolvedSamples.size < 3) unresolvedSamples.add(url.slice(0, 120));
        } else {
          tally[klass] += 1;
        }
      }
    }
    if (data.length < PAGE) break;
    from += PAGE;
  }

  return { table, column, rowsWithUrls, occurrences, distinct: distinct.size, tally, unresolvedSamples: [...unresolvedSamples] };
}

const asJson = process.argv.includes("--json");
const results = { browser: [], nonBrowser: [] };

for (const [table, column] of BROWSER_COLUMNS) results.browser.push(await censusColumn(table, column));
for (const [table, column] of NON_BROWSER_COLUMNS) results.nonBrowser.push(await censusColumn(table, column));

function totals(rows) {
  const sum = Object.fromEntries([...Object.values(MEDIA_CLASS), "UNRESOLVED"].map((k) => [k, 0]));
  let occurrences = 0;
  let rowsWithUrls = 0;
  for (const row of rows) {
    if (row.error) continue;
    occurrences += row.occurrences;
    rowsWithUrls += row.rowsWithUrls;
    for (const [k, v] of Object.entries(row.tally)) sum[k] += v;
  }
  return { occurrences, rowsWithUrls, sum };
}

if (asJson) {
  console.log(JSON.stringify({ results, browser: totals(results.browser), nonBrowser: totals(results.nonBrowser) }, null, 2));
} else {
  const trusted = [...trustedStorageOrigins()];
  console.log(`trusted Storage origins: ${trusted.join(", ") || "(none)"}\n`);
  const render = (label, rows) => {
    const t = totals(rows);
    console.log(`── ${label} ──`);
    console.log("table.column".padEnd(42), "rows".padStart(6), "urls".padStart(6), "storage".padStart(8), "provider".padStart(9), "link".padStart(6), "local".padStart(6), "unres".padStart(6));
    for (const row of rows) {
      if (row.error) { console.log(`${row.table}.${row.column}`.padEnd(42), "ERROR:", row.error); continue; }
      if (!row.occurrences) continue;
      console.log(
        `${row.table}.${row.column}`.padEnd(42),
        String(row.rowsWithUrls).padStart(6),
        String(row.occurrences).padStart(6),
        String(row.tally[MEDIA_CLASS.RORA_STORAGE] + row.tally[MEDIA_CLASS.RORA_MEDIA_REFERENCE]).padStart(8),
        String(row.tally[MEDIA_CLASS.EXTERNAL_PROVIDER]).padStart(9),
        String(row.tally[MEDIA_CLASS.EXTERNAL_LINK]).padStart(6),
        String(row.tally[MEDIA_CLASS.RORA_BACKEND_LOCAL]).padStart(6),
        String(row.tally.UNRESOLVED).padStart(6),
      );
      for (const sample of row.unresolvedSamples) console.log(" ".repeat(6), "unresolved:", sample);
    }
    console.log(
      "TOTAL".padEnd(42),
      String(t.rowsWithUrls).padStart(6),
      String(t.occurrences).padStart(6),
      String(t.sum[MEDIA_CLASS.RORA_STORAGE] + t.sum[MEDIA_CLASS.RORA_MEDIA_REFERENCE]).padStart(8),
      String(t.sum[MEDIA_CLASS.EXTERNAL_PROVIDER]).padStart(9),
      String(t.sum[MEDIA_CLASS.EXTERNAL_LINK]).padStart(6),
      String(t.sum[MEDIA_CLASS.RORA_BACKEND_LOCAL]).padStart(6),
      String(t.sum.UNRESOLVED).padStart(6),
    );
    console.log();
  };
  render("browser-facing media contracts", results.browser);
  render("worker / session payloads (NOT browser media)", results.nonBrowser);
}

process.exit(0);
