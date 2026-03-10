Claude Commander Script — Verse Visual Assets Pipeline V1.1 (Fix Folder Path + Verify End-to-End)

Mission:
The verse visual assets pipeline is implemented, but the backfill script is looking in the WRONG storage folder.
Update the backfill logic so it scans the ACTUAL bucket layout and writes correct assets JSONB, then verify the full pipeline end-to-end so the verse hero/background images render in Rora Main.

Context:
- Supabase Storage bucket: rora-media (public)
- Actual folder structure (truth from dashboard):
  rora-media/verse/<verseKey>/displayImages/
  Example:
  rora-media/verse/aesthetics/displayImages/AestheticHero.jpg
  rora-media/verse/aesthetics/displayImages/AestheticBackGrnd.jpg
- File naming convention already used (truth):
  {VerseName}Hero.jpg
  {VerseName}BackGrnd.jpg
  Examples:
  AestheticHero.jpg / AestheticBackGrnd.jpg
  AnimeHero.jpg / AnimeBackGrnd.jpg
  CarHero.jpg / CarBackGrnd.jpg
  TechHero.jpg / TechBackGrnd.jpg

Non-goals:
- Do NOT ask the user to move files.
- Do NOT change the frontend rendering logic unless absolutely required.
- Do NOT invent a new bucket layout. Use the real one above.

------------------------------------------------------------
0) Preflight (MANDATORY)

Inspect and summarize:
1) Backend:
- backend-logic/scripts/backfillVerseVisuals.js
- backend-logic/shared/storageUrl.js
- backend-logic/roraArch/contracts/verseMetadataRegistry.js (mapRow + visuals resolution)
- backend-logic/roraArch/services/recommendationService.js (verse objects include hero URLs)
- any storage resolver that builds public URLs

2) Supabase storage bucket usage in code:
- Confirm bucket name used for public URLs is "rora-media"
- Confirm URL resolver format matches Supabase public object URL pattern
- Confirm no hardcoded "displayImages/verse" remains after you fix backfill.

Deliverable: Write a short “Preflight Findings” section in your report.

------------------------------------------------------------
1) Fix the Backfill Script to scan the correct folder

Problem:
Current backfill logic scans:
- displayImages/verse/
But real assets live under:
- verse/<verseKey>/displayImages/

Required changes:
1.1 Update file listing scope in backfillVerseVisuals.js:
- For each verseKey in verse_metadata:
  List folder: `verse/${verseKey}/displayImages`
- Use Supabase Storage list() with:
  - bucket: rora-media
  - path: `verse/${verseKey}/displayImages`
  - pagination if needed (but current volumes are small)

1.2 Update filename matching rules:
- VerseName is derived from display_name minus " Verse" suffix:
  "Aesthetic Verse" -> "Aesthetic"
  "Anime Verse" -> "Anime"
  "Tech Verse" -> "Tech"
  "Car Verse" -> "Car"
- Match:
  `${VerseName}Hero.` ANY extension (jpg is expected right now)
  `${VerseName}BackGrnd.` ANY extension

1.3 Update assets JSONB paths written to verse_metadata.assets:
Write storage OBJECT KEYS that match the real folder:
- heroPath:       `verse/${verseKey}/displayImages/${VerseName}Hero.jpg`
- backgroundPath: `verse/${verseKey}/displayImages/${VerseName}BackGrnd.jpg`

Keep existing fields if present:
- searchGifPath
- carouselPaths

1.4 Keep --dryRun support:
- dryRun should print:
  verseKey
  found hero filename
  found background filename
  object keys to be written
  whether update is skipped (already correct)
- dryRun must NOT write to DB.

1.5 Make updates idempotent:
- Only update a verse row if the computed assets differ from stored assets.
- Do not overwrite non-empty searchGifPath/carouselPaths.

------------------------------------------------------------
2) Verify URL resolution is correct end-to-end

Goal:
Once assets JSONB is written, the API must return:
- heroImageUrl / heroBackgroundUrl as FULL PUBLIC URLs
- visuals.heroUrl / visuals.backgroundUrl as FULL PUBLIC URLs

2.1 Update (if needed) resolveVerseVisuals() to handle new object keys:
- It must accept heroPath/backgroundPath like:
  `verse/aesthetics/displayImages/AestheticHero.jpg`
- It must output:
  `https://<project>.supabase.co/storage/v1/object/public/rora-media/<objectKey>`

2.2 Confirm verseMetadataRegistry.js mapRow priority:
- assets-resolved URLs > scalar columns (hero_image_url, hero_background_url) > null
- Make sure the resolved URLs are placed into:
  heroImageUrl, heroBackgroundUrl, visuals.heroUrl, visuals.backgroundUrl

2.3 Confirm hub snapshot includes the resolved fields:
- recommendationService should pass through heroImageUrl/heroBackgroundUrl/visuals on verse objects used by:
  joined, recommended, directory, buckets

------------------------------------------------------------
3) Add a targeted verification command and checklist

3.1 Add/confirm npm script:
- backend-logic/package.json:
  "backfill:verseVisuals": "node scripts/backfillVerseVisuals.js"

3.2 Add a quick verify script output:
After backfill run, print a “Verification Summary”:
- total verses checked
- total updated
- verses missing hero
- verses missing background

3.3 Provide manual API verification steps (for the user):
- GET /rora/main/verses/metadata
  Confirm each verse entry now returns non-null heroImageUrl and heroBackgroundUrl
- GET /rora/main/verses/hub
  Confirm joined verses and directory entries include the URLs

Important:
Do NOT handwave. If something is still null, report why (file missing, naming mismatch, folder empty).

------------------------------------------------------------
4) Report Requirements

After you implement:
Output a report with:

A) What you changed
- files modified
- exact folder path now scanned
- exact matching rules (Hero/BackGrnd)

B) DB updates performed
- example of updated verse_metadata.assets object for one verse

C) End-to-end verification
- dryRun output snippet for one verse (short)
- real run summary
- confirmation that API returns resolved URLs

D) What is left for the user
- "Upload these files if missing" list (if any)
- "Run this command" (backfill)
- "Check these endpoints" (metadata + hub)
- "If images still do not render, check these frontend fields" (heroImageUrl/heroBackgroundUrl usage)

End.