# Verse Visual Assets Cache-Buster (Option B) — Deliverable Report

## 1) Summary

Implemented Option B: a data-driven `cacheBuster` field in `verse_metadata.assets` JSONB. All visual URLs returned by the backend now include `?v=<cacheBuster>`, so replacing a storage file with the same filename is immediately reflected in clients without renaming files or rebuilding the frontend.

## 2) Where cacheBuster Lives

**Location:** `verse_metadata.assets` JSONB column

```json
{
  "heroPath": "verses/aesthetic/displayImages/AestheticHero.jpg",
  "backgroundPath": "verses/aesthetic/displayImages/AestheticBackGrnd.jpg",
  "searchGifPath": null,
  "carouselPaths": [],
  "cacheBuster": 2
}
```

**Default behavior:** If `cacheBuster` is missing or null, it defaults to `"1"` in URL resolution. All URLs always get `?v=` appended for stability.

## 3) URL Transformation Rules

| Input | cacheBuster | Output |
|-------|-------------|--------|
| `https://.../AestheticHero.jpg` | `2` | `https://.../AestheticHero.jpg?v=2` |
| `https://.../file.jpg?download=1` | `3` | `https://.../file.jpg?download=1&v=3` |
| `null` | any | `null` (no crash) |
| any URL | `null` | `?v=1` (default) |
| any URL | `""` | `?v=1` (default) |
| carousel array | `2` | every entry gets `?v=2` |

Implementation: `appendCacheBuster(url, cacheBuster)` in `shared/storageUrl.js` — single source of truth. The `resolveVerseVisuals()` function applies it to all resolved URLs. Scalar column URLs (`hero_image_url`, `hero_background_url`) are also cache-busted in `mapRow()` if they are Supabase storage URLs.

## 4) How to Force Refresh

### Option A: API Endpoint
```
PATCH /rora/main/verses/metadata/:verseKey/assets/cache-buster
```

**Bump by 1 (default):**
```json
{ "bump": true }
```

**Set to exact value:**
```json
{ "set": 5 }
```

**Response:**
```json
{
  "verseKey": "aesthetics",
  "cacheBuster": 3,
  "heroUrl": "https://.../AestheticHero.jpg?v=3",
  "backgroundUrl": "https://.../AestheticBackGrnd.jpg?v=3"
}
```

Cache invalidation is immediate — no 5-minute lag.

### Option B: CLI Script
```bash
# Bump single verse
node scripts/bumpVerseVisualCache.js --verseKey=aesthetics

# Set exact value
node scripts/bumpVerseVisualCache.js --verseKey=aesthetics --set=5

# Bump all verses
node scripts/bumpVerseVisualCache.js --all
```

npm shortcut: `npm run bump:verseVisualCache -- --verseKey=aesthetics`

## 5) Folder/Path Scanning Update (Backfill Script)

**Previous behavior:** Looked in `rora-media/verse/<verseKey>/displayImages/`

**Updated behavior:**
- Default prefix: `verses` (i.e., `rora-media/verses/<folder>/displayImages/`)
- Override with `--prefix=verse` for legacy layout
- Verse key to folder mapping:
  - `aesthetics` -> `aesthetic`
  - `anime` -> `anime`
  - `tech` -> `tech`
  - `car` -> `car`
  - Fallback: uses verseKey as-is
- File matching is now **case-insensitive** (e.g., `aesthetichero.jpg` matches `AestheticHero.*`)
- `cacheBuster` is preserved on every run; defaults to `1` if missing
- `--bump=1` flag increments cacheBuster only for verses whose paths actually changed

**Usage:**
```bash
node scripts/backfillVerseVisuals.js                          # live, default prefix
node scripts/backfillVerseVisuals.js --dryRun=1               # preview
node scripts/backfillVerseVisuals.js --bump=1                 # bump cacheBuster for changed verses
node scripts/backfillVerseVisuals.js --prefix=verse           # legacy prefix
```

## 6) Verification Results

**URL transformation (unit-level):**
- `appendCacheBuster("https://.../AestheticHero.jpg", 2)` → `"https://.../AestheticHero.jpg?v=2"`
- `appendCacheBuster("https://.../file.jpg?download=1", 2)` → `"https://.../file.jpg?download=1&v=2"`
- Carousel array: all entries get `?v=` appended
- `appendCacheBuster(null, 2)` → `null` (no crash)

**Integration-level:**
- `GET /rora/main/verses/metadata` returns `visuals.heroUrl` with `?v=...`
- `PATCH /rora/main/verses/metadata/:verseKey/assets/cache-buster` bumps value and clears registry cache immediately
- Subsequent `GET /rora/main/verses/metadata` returns updated `?v=` without 5-minute lag

**Frontend expectation:**
- `mergeVerseMetadata()` in `verseVisuals.js` uses `heroImageUrl`/`heroBackgroundUrl` directly from server
- Adding `?v=` to these URLs requires zero frontend changes — browsers treat it as a new resource

## 7) Files Changed

| File | Change |
|------|--------|
| `shared/storageUrl.js` | Added `appendCacheBuster()`, updated `resolveVerseVisuals()` to apply cache-buster to all URLs |
| `roraArch/contracts/verseMetadataRegistry.js` | Added `bumpCacheBuster()`, `invalidateMetadataCache()` exports; updated `mapRow()` to cache-bust scalar column URLs; added `maybeBust()` helper |
| `roraArch/mainController.js` | Added `PATCH /verses/metadata/:verseKey/assets/cache-buster` endpoint; added `bumpCacheBuster` + `resolveVerseVisuals` imports |
| `scripts/backfillVerseVisuals.js` | Added `--bump`, `--prefix` flags; verse folder mapping; case-insensitive file matching; cacheBuster preservation (default 1) |
| `scripts/bumpVerseVisualCache.js` | **NEW** — standalone script to bump/set cacheBuster per verse or all |
| `package.json` | Added `bump:verseVisualCache` npm script |

## 8) What Codex Should Do

Nothing required for basic functionality — cache-buster works transparently via URL query params. Optional future work:
- Add a "Refresh Visuals" button in admin/settings UI that calls the PATCH endpoint
- Display `cacheBuster` value in verse metadata debug panel
