/**
 * Backfill Verse Visuals
 *
 * Maps uploaded files in Supabase Storage to verse_metadata.assets JSONB.
 *
 * Bucket layout (per verse):
 *   rora-media/verse/<verseKey>/displayImages/{VerseName}Hero.<ext>
 *   rora-media/verse/<verseKey>/displayImages/{VerseName}BackGrnd.<ext>
 *
 * Usage:
 *   node scripts/backfillVerseVisuals.js              # live run
 *   node scripts/backfillVerseVisuals.js --dryRun=1   # preview only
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

const BUCKET = "rora-media";
const DRY_RUN = process.argv.includes("--dryRun=1") || process.argv.includes("--dry-run");

/**
 * List files in a verse's displayImages folder.
 * Path: verse/<verseKey>/displayImages
 */
async function listVerseDisplayImages(verseKey) {
  const folder = `verse/${verseKey}/displayImages`;
  const { data, error } = await supabase.storage.from(BUCKET).list(folder, {
    limit: 500,
    sortBy: { column: "name", order: "asc" },
  });
  if (error) {
    console.error(`  Failed to list ${folder}:`, error.message);
    return [];
  }
  return (data || []).filter((f) => f.name && !f.name.endsWith("/"));
}

function deriveVerseName(displayName) {
  // "Aesthetic Verse" -> "Aesthetic", "Tech Verse" -> "Tech"
  return displayName.replace(/\s+Verse$/i, "").replace(/\s+/g, "");
}

async function main() {
  console.log(`\n=== Backfill Verse Visuals ${DRY_RUN ? "(DRY RUN)" : "(LIVE)"} ===\n`);

  // 1. Load all verses from verse_metadata
  const { data: verses, error: verseErr } = await supabase
    .from("verse_metadata")
    .select("verse_key, display_name, assets, is_enabled, is_public")
    .order("verse_key");

  if (verseErr) {
    console.error("Failed to load verse_metadata:", verseErr.message);
    process.exit(1);
  }

  console.log(`Found ${verses.length} verse(s) in verse_metadata\n`);

  // 2. Process each verse individually
  let updated = 0;
  let missingHero = 0;
  let missingBg = 0;

  for (const verse of verses) {
    const verseKey = verse.verse_key;
    const verseName = deriveVerseName(verse.display_name);
    const folder = `verse/${verseKey}/displayImages`;

    console.log(`[${verseKey}] scanning ${BUCKET}/${folder}/`);

    const files = await listVerseDisplayImages(verseKey);
    if (files.length > 0) {
      console.log(`  files: ${files.map((f) => f.name).join(", ")}`);
    } else {
      console.log(`  (empty folder)`);
    }

    const heroPrefix = `${verseName}Hero.`;
    const bgPrefix = `${verseName}BackGrnd.`;

    const heroFile = files.find((f) => f.name.startsWith(heroPrefix));
    const bgFile = files.find((f) => f.name.startsWith(bgPrefix));

    const heroPath = heroFile ? `${folder}/${heroFile.name}` : null;
    const bgPath = bgFile ? `${folder}/${bgFile.name}` : null;

    if (!heroFile) {
      missingHero++;
      console.log(`  missing hero (expected ${heroPrefix}*)`);
    }
    if (!bgFile) {
      missingBg++;
      console.log(`  missing background (expected ${bgPrefix}*)`);
    }

    // Build new assets, preserving existing searchGifPath/carouselPaths
    const currentAssets = verse.assets && typeof verse.assets === "object" ? verse.assets : {};
    const newAssets = {
      heroPath: heroPath || currentAssets.heroPath || null,
      backgroundPath: bgPath || currentAssets.backgroundPath || null,
      searchGifPath: currentAssets.searchGifPath || null,
      carouselPaths: currentAssets.carouselPaths || [],
    };

    const changed =
      newAssets.heroPath !== (currentAssets.heroPath || null) ||
      newAssets.backgroundPath !== (currentAssets.backgroundPath || null);

    if (changed) {
      console.log(`  -> will write:`);
      console.log(`     heroPath:       ${newAssets.heroPath}`);
      console.log(`     backgroundPath: ${newAssets.backgroundPath}`);

      if (!DRY_RUN) {
        const { error: updateErr } = await supabase
          .from("verse_metadata")
          .update({ assets: newAssets, updated_at: new Date().toISOString() })
          .eq("verse_key", verseKey);

        if (updateErr) {
          console.error(`  UPDATE FAILED: ${updateErr.message}`);
          continue;
        }
        console.log(`  UPDATED`);
      }
      updated++;
    } else {
      console.log(`  no change needed`);
    }
    console.log();
  }

  console.log(`=== Verification Summary ===`);
  console.log(`  Verses checked:   ${verses.length}`);
  console.log(`  Updated:          ${updated}`);
  console.log(`  Missing hero:     ${missingHero}`);
  console.log(`  Missing bg:       ${missingBg}`);
  if (DRY_RUN) console.log(`  (DRY RUN — no DB writes made)`);
  console.log();
}

main().catch((err) => {
  console.error("Backfill failed:", err);
  process.exit(1);
});
