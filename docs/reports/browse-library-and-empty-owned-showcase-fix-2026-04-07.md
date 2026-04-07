# Browse Library And Empty Owned Showcase Fix Report

Date: 2026-04-07

## Summary

Implemented a targeted browse-library and `My Verses` empty-state fix pass.

This pass addressed three user-facing problems:

- browse library rendering no verses
- browse-mode top chrome not keeping the search centered while the browse/settings island sits on the far right
- `My Verses` empty state not matching the new black showcase shell layout

## Root Cause Findings

### 1. Browse library backend query was broken

The browse source in `fetchDiscoverUserVerses` was still querying:

- `created_at` from `public.verses`
- `status = 'active'`
- `visibility = 'public'`
- `is_predefined = false`

Live schema verification showed `public.verses` does not have a `created_at` column, so the discover query was structurally wrong for production.

### 2. Browse library inclusion rule was too narrow

Live production counts showed:

- `4` predefined public verses
- `1` non-predefined public verse
- `5` non-predefined invite-only verses

So even if the broken query had not failed, the old inclusion rule would still have excluded:

- all predefined verses
- all invite-only verses

That meant the library was omitting `9` of the `10` live verses in production.

## Fixed

### 1. Browse backend inclusion and ordering

Updated the discover model/query to:

- stop selecting and ordering by nonexistent `created_at`
- order by `verse_id desc`
- include predefined verses
- include invite-only verses
- exclude `visibility='private'`
- exclude terminal statuses (`archived`, `deleted`, `removed`)

This aligns the endpoint with the requested “all verses except private” behavior.

### 2. Browse library row categorization

Changed the browse-library shelf builder so the default library now renders rows as:

- `Available now`
- `Invite only`
- `Coming soon`

Coming-soon classification uses the predefined verse readiness map, so `tech`, `anime`, and `car` land in the dedicated `Coming soon` row instead of appearing mixed into the live row.

### 3. Browse library card behavior

Updated browse cards to show a status pill:

- `Public`
- `Invite only`
- `Core verse`
- `Coming soon`

Coming-soon cards are now visibly marked and their open actions are disabled.

### 4. Browse top chrome alignment

Adjusted the browse-mode top chrome so:

- the search bar stays centered
- the browse/settings island sits on the far right

This was done by changing the browse-mode top chrome to a centered middle-column layout on desktop while preserving the existing stacked fallback on smaller layouts.

### 5. Empty My Verses showcase

Replaced the old empty owned placeholder block with the same showcase shell structure used by the owned carousel:

- pure-black background
- pure-black hero rectangle
- pure-black right-side description card
- pure-black right-side stats card
- existing borders and panel lines preserved
- hero rectangle now shows the default message:
  - `You don’t have any verses, create one.`

## Partially Fixed

### 1. Search-mode browse categorization

Default browse mode now uses row-based categorization, including a dedicated `Coming soon` row.

When a search query is active, results still collapse into a single `Search results` shelf rather than being split into multiple status rows.

This is acceptable for search narrowing, but it is not the same presentation as the default browsable shelf layout.

## Verification

Ran:

- `node --check backend-logic/verseArch/verseModel.js`
- `node --check backend-logic/verseArch/verseService.js`
- `cd rora-frontend && npm run build`

Live production evidence gathered:

- `public.verses` column list confirmed `created_at` does not exist
- live visibility/status counts confirmed:
  - `5` public active
  - `5` invite_only active
- live predefined split confirmed:
  - `4` predefined public
  - `1` non-predefined public
  - `5` non-predefined invite_only
- live verse sample confirmed the browse source needs to include:
  - predefined verses: `aesthetics`, `tech`, `anime`, `car`
  - user-created invite-only verses

Results:

- backend syntax checks passed
- frontend production build passed
- existing Vite large-chunk warning remains, but no new build blocker was introduced

## Files Changed

- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/verseService.js`
- `rora-frontend/src/main/sections/VersesSection.jsx`
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/main.css`

## Runtime Note

The browse-library backend fix changes server code, not DB state. If the backend process is already running without auto-reload, it needs a restart or redeploy before the library will begin returning the widened verse set.

## Final Status

Fixed:

- browse-library empty-result root cause
- browse inclusion rule
- coming-soon row grouping
- browse top chrome alignment
- black empty `My Verses` showcase shell

Remaining gap:

- no live browser/manual validation was run after these changes
