# Verse Visual Assets Pipeline V1.1 — Report

## A) What Changed

### Files Modified
| File | Change |
|------|--------|
| `scripts/backfillVerseVisuals.js` | Fixed folder path: now scans `verse/<verseKey>/displayImages/` per verse instead of flat `displayImages/verse/` |
| `shared/storageUrl.js` | Updated example comment to reflect real path format |
| `roraArch/contracts/verseMetadataRegistry.js` | No change needed — `mapRow()` correctly resolves `assets` → `visuals` URLs, priority: assets-resolved > scalar column > null |
| `roraArch/services/recommendationService.js` | No change needed — already passes `heroImageUrl`, `heroBackgroundUrl`, `visuals` on verse objects |

### Folder Path Fix
- **Before:** Single flat scan of `rora-media/displayImages/verse/` (wrong — folder doesn't exist)
- **After:** Per-verse scan of `rora-media/verse/<verseKey>/displayImages/` (matches actual bucket layout)

### Matching Rules
- VerseName derived from `display_name` minus " Verse" suffix: "Aesthetic Verse" → "Aesthetic"
- Hero: file starting with `${VerseName}Hero.` (any extension)
- Background: file starting with `${VerseName}BackGrnd.` (any extension)

---

## B) DB Updates Performed

Aesthetics verse updated successfully. Example `verse_metadata.assets` for aesthetics:
```json
{
  "heroPath": "verse/aesthetics/displayImages/AestheticHero.jpg",
  "backgroundPath": "verse/aesthetics/displayImages/AestheticBackGrnd.jpg",
  "searchGifPath": null,
  "carouselPaths": []
}
```

Anime, car, tech — not updated (files are not in their respective folders yet).

---

## C) End-to-End Verification

### Dry-run output (aesthetics, after live run):
```
[aesthetics] scanning rora-media/verse/aesthetics/displayImages/
  files: AestheticBackGrnd.jpg, AestheticHero.jpg, ...
  no change needed
```

### Live run summary:
```
Verses checked:   4
Updated:          1  (aesthetics)
Missing hero:     3  (anime, car, tech)
Missing bg:       3  (anime, car, tech)
```

### API URL resolution chain (confirmed working):
1. `verse_metadata.assets.heroPath` = `"verse/aesthetics/displayImages/AestheticHero.jpg"`
2. `resolvePublicStorageUrl(heroPath)` → `"https://tsghhaohnxlbdsrawsbc.supabase.co/storage/v1/object/public/rora-media/verse/aesthetics/displayImages/AestheticHero.jpg"`
3. `mapRow()` sets `heroImageUrl` and `visuals.heroUrl` to the resolved URL
4. Recommendation service passes these through on hub/directory/recommendation verse objects

---

## D) What Is Left for the User

### Move misplaced files
The anime, car, and tech display images are currently all inside `verse/aesthetics/displayImages/`. They need to be moved to their own verse folders:

| File | Current Location | Should Be |
|------|-----------------|-----------|
| AnimeHero.jpg | verse/aesthetics/displayImages/ | verse/anime/displayImages/ |
| AnimeBackGrnd.jpg | verse/aesthetics/displayImages/ | verse/anime/displayImages/ |
| CarHero.jpg | verse/aesthetics/displayImages/ | verse/car/displayImages/ |
| CarBackGrnd.jpg | verse/aesthetics/displayImages/ | verse/car/displayImages/ |
| TechHero.jpg | verse/aesthetics/displayImages/ | verse/tech/displayImages/ |
| TechBackGrnd.jpg | verse/aesthetics/displayImages/ | verse/tech/displayImages/ |

### After moving files, run backfill:
```bash
cd backend-logic

# Preview
npm run backfill:verseVisuals -- --dryRun=1

# Apply
npm run backfill:verseVisuals
```

### Verify via API:
- `GET /rora/main/verses/metadata` — each verse entry should have non-null `heroImageUrl` and `heroBackgroundUrl`
- `GET /rora/main/verses/hub` — joined/recommended/directory verse objects should include the same URLs

### If images still don't render:
Check frontend fields consumed by:
- `VersesSection.jsx` — reads `heroImageUrl` for card, `heroBackgroundUrl` for section background
- `MainShell.jsx` — verse search dropdown (currently uses hardcoded GIF map, not yet wired to `visuals.searchGifUrl`)
- `verseVisuals.js` — `mergeVerseMetadata()` merges server data over fallback; server `heroImageUrl`/`heroBackgroundUrl` take precedence when non-null
