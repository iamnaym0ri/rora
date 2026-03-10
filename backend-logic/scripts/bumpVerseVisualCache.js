/**
 * Bump Verse Visual Cache Buster
 *
 * Increments or sets assets.cacheBuster for a verse so clients
 * fetch fresh images even when the storage filename hasn't changed.
 *
 * Usage:
 *   node scripts/bumpVerseVisualCache.js --verseKey=aesthetics          # bump by 1
 *   node scripts/bumpVerseVisualCache.js --verseKey=aesthetics --set=5  # set to 5
 *   node scripts/bumpVerseVisualCache.js --all                          # bump all verses
 */

import dotenv from "dotenv";
dotenv.config();

import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY/SUPABASE_ANON_KEY");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false },
});

const STORAGE_BASE = `${SUPABASE_URL.replace(/\/+$/, "")}/storage/v1/object/public/rora-media`;

function parseArg(name) {
  const arg = process.argv.find((a) => a.startsWith(`--${name}=`));
  return arg ? arg.split("=").slice(1).join("=") : null;
}

const verseKeyArg = parseArg("verseKey");
const setArg = parseArg("set");
const bumpAll = process.argv.includes("--all");

if (!verseKeyArg && !bumpAll) {
  console.error("Usage: --verseKey=<key> or --all");
  process.exit(1);
}

async function bumpVerse(verseKey, setVal) {
  const { data: row, error: fetchErr } = await supabase
    .from("verse_metadata")
    .select("assets, display_name")
    .eq("verse_key", verseKey)
    .maybeSingle();

  if (fetchErr) {
    console.error(`  [${verseKey}] fetch error:`, fetchErr.message);
    return;
  }
  if (!row) {
    console.error(`  [${verseKey}] not found`);
    return;
  }

  const assets = row.assets && typeof row.assets === "object" ? row.assets : {};
  const oldCb = Number(assets.cacheBuster) || 0;
  const newCb = setVal != null ? Number(setVal) : oldCb + 1;
  assets.cacheBuster = newCb;

  const { error: updateErr } = await supabase
    .from("verse_metadata")
    .update({ assets, updated_at: new Date().toISOString() })
    .eq("verse_key", verseKey);

  if (updateErr) {
    console.error(`  [${verseKey}] update error:`, updateErr.message);
    return;
  }

  const heroUrl = assets.heroPath ? `${STORAGE_BASE}/${assets.heroPath}?v=${newCb}` : null;
  const bgUrl = assets.backgroundPath ? `${STORAGE_BASE}/${assets.backgroundPath}?v=${newCb}` : null;

  console.log(`  [${verseKey}] cacheBuster: ${oldCb} -> ${newCb}`);
  if (heroUrl) console.log(`    heroUrl:       ${heroUrl}`);
  if (bgUrl) console.log(`    backgroundUrl: ${bgUrl}`);
}

async function main() {
  console.log("\n=== Bump Verse Visual Cache ===\n");

  if (bumpAll) {
    const { data: verses, error } = await supabase
      .from("verse_metadata")
      .select("verse_key")
      .order("verse_key");

    if (error) {
      console.error("Failed to load verses:", error.message);
      process.exit(1);
    }

    for (const v of verses) {
      await bumpVerse(v.verse_key, setArg);
    }
  } else {
    await bumpVerse(verseKeyArg, setArg);
  }

  console.log("\nDone.\n");
}

main().catch((err) => {
  console.error("Bump failed:", err);
  process.exit(1);
});
