# Verse Hub Recommendation Shelves Removal

Date: 2026-04-10

## Scope

Remove the unintended extra Verse Hub shelf sections that appeared when an account had recommendation buckets populated.

## Root Cause

The Verse Hub had two separate recommendation presentations active at the same time:

- the intended right-side recommendation panel
- an additional bottom shelf renderer for recommendation buckets

Those extra shelves were built from:

- `likelyNext`
- `friendRelevant`
- `trending`

and rendered as standalone sections below the hero area.

That behavior only showed up for accounts with actual recommendation bucket data, which is why fully joined accounts looked normal while accounts like `mr.jj` showed the distorted expanded layout.

## Change Made

Updated `rora-frontend/src/main/sections/VersesSection.jsx` to remove the default Verse Hub bucket-shelf render path.

Removed:

- the `shelfRows` computed bucket list
- the bottom `main-verse-shelves` block that rendered those bucket sections

Preserved:

- the right-side recommendation panel
- browse library shelves
- backend recommendation logic and bucket generation

This keeps the intended Verse Hub layout intact while avoiding a broader backend or recommendation-contract change.

## Verification

Ran:

- `rg -n "shelfRows|Likely next|Trending now|Friend relevant" rora-frontend/src/main/sections/VersesSection.jsx`
- `npm run build` in `rora-frontend`

Results:

- no remaining default Verse Hub shelf references in `VersesSection.jsx`
- frontend production build passed

## Files Changed

- `rora-frontend/src/main/sections/VersesSection.jsx`
