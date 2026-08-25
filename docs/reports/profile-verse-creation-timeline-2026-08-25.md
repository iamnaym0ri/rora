# Profile Verse creation timeline correction

Date: 2026-08-25

## Outcome

Rora Main profile Verse cards now use the Verse's canonical creation time instead of the profile-publication rollout timestamp. Recent creation ages stay inside the card metadata until four weeks; older Verses are grouped under centered exact calendar-date separators, with one separator shared by Verses created on the same local calendar day.

## Audit finding

`profileVerseLibraryService` previously mapped:

```text
createdAt <- profile_verse_publications.created_at
```

That field means “published to Main,” not “Verse created.” The profile realignment backfilled every publication row together on 2026-08-24, so the affected profile had 29 distinct Verses but only one publication timestamp. This produced the false repeated `22h` age.

Live comparison showed the owner-membership records retained the original birth dates from April through August. Newer Verse creation transactions also create the owner membership immediately after the Verse row, making that the best existing backfill authority.

## Fixed

### Canonical database field

- Added `public.verses.created_at timestamptz not null default now()`.
- Backfilled existing self-Verses from the original owner's `verse_memberships.created_at`.
- Fallback order for incomplete historical rows is owner subaccount, first recipe instance, profile publication, then migration time.
- Added a partial owner/timeline index on `(owner_user_id, created_at desc, verse_id desc)`.
- Preserved a durable migration because this is a core Verse-table contract change.

Migration:

- `backend-logic/scripts/sql/2026-08-25_verses_creation_timestamp.sql`

The migration was applied to the live production database on 2026-08-25.

Live proof after application:

- 64 Verse rows total.
- 0 null `created_at` values.
- Column is `NOT NULL` with `now()` default.
- Earliest retained creation: 2026-04-06.
- The tested profile returns 29 valid and 29 distinct creation timestamps while retaining one distinct publication timestamp.

### Profile and Friends Corner payloads

- Profile Verse payload `createdAt` now comes from `verses.created_at`.
- Added `publishedAt` separately so creation and publication remain semantically distinct.
- Friends Corner also uses the canonical Verse timestamp, preventing the publication backfill from falsely marking every old friend Verse as newly created.

Files:

- `backend-logic/roraArch/services/profileVerseLibraryService.js`
- `backend-logic/roraArch/services/friendsCornerService.js`

### Timeline presentation

- Under one week: inline `ns`, `nm`, `nh`, or `nd` metadata.
- One week through anything younger than four weeks: inline `1 week ago`, `2 weeks ago`, or `3 weeks ago` metadata.
- Four weeks and older: no inline age; an exact `Mon D, YYYY` separator appears above the cluster.
- Multiple old Verses created on the same local calendar date share one separator.
- Timeline items are explicitly sorted by creation time, then Verse ID for deterministic ties.

Files:

- `rora-frontend/src/main/profileLibrary/profileVerseTimeline.js`
- `rora-frontend/src/main/profileLibrary/ProfileVerseLibrary.jsx`

## Verification

Passed:

- Backend syntax checks for both affected services.
- `node tests/profileVerseLibrary.contract.mjs`, including exact four-week boundary and same-day grouping assertions.
- `node tests/mainFeedReliabilityContract.mjs`.
- Live `fetchProfileVerseLibrary` proof: 29 items, 0 invalid creation dates, 29 unique creation timestamps, one publication timestamp.
- Targeted ESLint with zero errors.
- Playwright profile timeline test proving `22h` and `1 week ago` remain inline, a week label is not a separator, two same-day old Verses share one exact-date separator, and a prior day starts another.
- `npm run build`, including the 9,400-case Command Panel freeze gate and production Vite build.
- `git diff --check`.

## Status classification

- Fixed: canonical Verse creation timestamp and production backfill.
- Fixed: profile payload semantics.
- Fixed: recent inline ages and older exact-date clustering.
- Fixed: Friends Corner creation dates.
- Deferred: none for this request.
