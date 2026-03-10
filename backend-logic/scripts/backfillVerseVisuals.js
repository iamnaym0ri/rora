/**
 * Backfill Verse Visuals
 *
 * Maps uploaded files in Supabase Storage to verse_metadata.assets JSONB.
 *
 * Bucket layout (per verse):
 *   rora-media/<prefix>/<folder>/displayImages/{VerseName}Hero.<ext>
 *   rora-media/<prefix>/<folder>/displayImages/{VerseName}BackGrnd.<ext>
 *
 * Default prefix: "verses" (e.g., rora-media/verses/aesthetic/displayImages/...)
 * Override with --prefix=verse for legacy layout.
 *
 * Verse folder mapping: verseKey -> folder name
 *   aesthetics -> aesthetic, anime -> anime, tech -> tech, car -> car
 *   Falls back to verseKey if no explicit mapping.
 *
 * Usage:
 *   node scripts/backfillVerseVisuals.js              # live run
 *   node scripts/backfillVerseVisuals.js --dryRun=1   # preview only
 *   node scripts/backfillVerseVisuals.js --bump=1     # bump cacheBuster for updated verses
 *   node scripts/backfillVerseVisuals.js --prefix=verse  # use "verse" prefix instead of "verses"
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
const BUMP = process.argv.includes("--bump=1") || process.argv.includes("--bump");

// Parse --prefix flag
const prefixArg = process.argv.find((a) => a.startsWith("--prefix="));
const DEFAULT_PREFIX = prefixArg ? prefixArg.split("=")[1] : "verses";

// Verse key -> storage folder name mapping
const VERSE_FOLDER_MAP = {
  aesthetics: "aesthetic",
  anime: "anime",
  tech: "tech",
  car: "car",
};

function getVerseFolder(verseKey) {
  return VERSE_FOLDER_MAP[verseKey] || verseKey;
}

/**
 * List files in a verse's displayImages folder.
 * Tries the configured prefix path.
 */
async function listVerseDisplayImages(verseKey) {
  const folder = `${DEFAULT_PREFIX}/${getVerseFolder(verseKey)}/displayImages`;
  const { data, error } = await supabase.storage.from(BUCKET).list(folder, {
    limit: 500,
    sortBy: { column: "name", order: "asc" },
  });
  if (error) {
    console.error(`  Failed to list ${folder}:`, error.message);
    return { files: [], folder };
  }
  return {
    files: (data || []).filter((f) => f.name && !f.name.endsWith("/")),
    folder,
  };
}

function deriveVerseName(displayName) {
  // "Aesthetic Verse" -> "Aesthetic", "Tech Verse" -> "Tech"
  return displayName.replace(/\s+Verse$/i, "").replace(/\s+/g, "");
}

async function main() {
  console.log(`\n=== Backfill Verse Visuals ${DRY_RUN ? "(DRY RUN)" : "(LIVE)"}${BUMP ? " +BUMP" : ""} ===`);
  console.log(`  Prefix: ${DEFAULT_PREFIX}`);
  console.log();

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

    console.log(`[${verseKey}] scanning ${BUCKET}/${DEFAULT_PREFIX}/${getVerseFolder(verseKey)}/displayImages/`);

    const { files, folder } = await listVerseDisplayImages(verseKey);
    if (files.length > 0) {
      console.log(`  files: ${files.map((f) => f.name).join(", ")}`);
    } else {
      console.log(`  (empty folder)`);
    }

    // Case-insensitive matching for hero and background files
    const heroPrefix = `${verseName}Hero.`.toLowerCase();
    const bgPrefix = `${verseName}BackGrnd.`.toLowerCase();

    const heroFile = files.find((f) => f.name.toLowerCase().startsWith(heroPrefix));
    const bgFile = files.find((f) => f.name.toLowerCase().startsWith(bgPrefix));

    const heroPath = heroFile ? `${folder}/${heroFile.name}` : null;
    const bgPath = bgFile ? `${folder}/${bgFile.name}` : null;

    if (!heroFile) {
      missingHero++;
      console.log(`  missing hero (expected ${verseName}Hero.* case-insensitive)`);
    }
    if (!bgFile) {
      missingBg++;
      console.log(`  missing background (expected ${verseName}BackGrnd.* case-insensitive)`);
    }

    // Build new assets, preserving existing fields including cacheBuster
    const currentAssets = verse.assets && typeof verse.assets === "object" ? verse.assets : {};
    const newAssets = {
      heroPath: heroPath || currentAssets.heroPath || null,
      backgroundPath: bgPath || currentAssets.backgroundPath || null,
      searchGifPath: currentAssets.searchGifPath || null,
      carouselPaths: currentAssets.carouselPaths || [],
      cacheBuster: currentAssets.cacheBuster ?? 1, // preserve existing, default to 1 if missing
    };

    const changed =
      newAssets.heroPath !== (currentAssets.heroPath || null) ||
      newAssets.backgroundPath !== (currentAssets.backgroundPath || null);

    if (changed) {
      // If --bump flag and assets changed, increment cacheBuster
      if (BUMP) {
        newAssets.cacheBuster = (Number(currentAssets.cacheBuster) || 0) + 1;
        console.log(`  -> bumping cacheBuster to ${newAssets.cacheBuster}`);
      }

      console.log(`  -> will write:`);
      console.log(`     heroPath:       ${newAssets.heroPath}`);
      console.log(`     backgroundPath: ${newAssets.backgroundPath}`);
      console.log(`     cacheBuster:    ${newAssets.cacheBuster}`);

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
      // Even if paths didn't change, ensure cacheBuster exists
      if (currentAssets.cacheBuster == null) {
        console.log(`  paths unchanged, but setting cacheBuster=1 (was missing)`);
        if (!DRY_RUN) {
          const patchAssets = { ...currentAssets, cacheBuster: 1 };
          await supabase
            .from("verse_metadata")
            .update({ assets: patchAssets, updated_at: new Date().toISOString() })
            .eq("verse_key", verseKey);
        }
      } else {
        console.log(`  no change needed (cacheBuster=${currentAssets.cacheBuster})`);
      }
    }
    console.log();
  }

  console.log(`=== Verification Summary ===`);
  console.log(`  Verses checked:   ${verses.length}`);
  console.log(`  Updated:          ${updated}`);
  console.log(`  Missing hero:     ${missingHero}`);
  console.log(`  Missing bg:       ${missingBg}`);
  console.log(`  Prefix used:      ${DEFAULT_PREFIX}`);
  if (DRY_RUN) console.log(`  (DRY RUN — no DB writes made)`);
  if (BUMP) console.log(`  (BUMP — cacheBuster incremented for updated verses)`);
  console.log();
}

main().catch((err) => {
  console.error("Backfill failed:", err);
  process.exit(1);
});
