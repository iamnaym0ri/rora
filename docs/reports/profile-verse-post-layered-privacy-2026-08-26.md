# Profile Verse Post Layered Privacy — 2026-08-26

## Outcome

The Verse post settings overlay and its enforcement now use one explicit layered model:

1. The viewer must be allowed to open the owner's overall profile.
2. The viewer must pass the selected profile-post audience.
3. The profile-post audience may never be broader than the Verse's canonical visibility tier.

The effective audience is the intersection of all three gates. A post-level choice never opens a profile or Verse more broadly.

## Audit findings

### Fixed: misleading `Everyone` wording

The stored `public` publication audience did not bypass overall profile privacy. Profile aggregate routes gated the profile first, so `Everyone` actually meant everyone who could already open the profile. The label overstated the audience and did not expose profile visibility as the outer gate.

The option is now **Follow profile visibility** and names the owner's current Public, Friends, or Private profile gate in its description. It also explains that future overall profile-visibility changes update the effective audience.

### Fixed: inherited and fixed friends audiences looked identical

`Match Verse access` and `Friends only` could both display a current result of friends. Their important behavioral difference was hidden:

- inherited mode changes automatically when Verse visibility changes;
- fixed friends mode stays restricted to accepted Rora friends while the Verse tier permits it; a stricter Verse setting can still narrow it.

The overlay now calls these **Follow Verse visibility** and **Rora friends only**, with copy explaining dynamic versus fixed behavior. This is intentionally a visibility-tier rule, not a claim that every viewer is a Verse member.

### Fixed: direct engagement bypassed the overall profile gate

Profile aggregation checked overall profile visibility before loading Verse cards. Direct profile Verse comment and like routes rechecked blocks and publication audience, but did not recheck whether the viewer could open the owner's profile. A caller who knew a Verse ID could therefore reach a public-audience profile-post endpoint even when the outer profile was restricted.

`loadPublishedProfileVerse` now calls the canonical profile visibility resolver before returning the post. Comment reads, comment writes/edits/deletes, and likes all reuse that function and therefore fail closed together. The library service also performs a defensive profile check so a future caller cannot bypass the gate by supplying a viewer relationship directly.

### Fixed: Friends and Private profile settings had identical access

The canonical profile resolver sent both Friends and Private through the same friendship check. This contradicted the three-option settings control.

The enforced meanings are now:

| Overall profile setting | Who can open it |
| --- | --- |
| Public | Anyone, including guests |
| Friends | The owner and accepted Rora friends |
| Private | The owner only |

Search results and limited-profile presentation now use the same policy. Friend Activity and Friends Corner also suppress Verse-post projections from owner-only Private profiles.

## Overlay wording

- **Follow Verse visibility** — automatically tracks Verse visibility changes and states the current resulting post limit.
- **Follow profile visibility** — uses the overall profile gate and follows future profile-visibility changes; available only when the Verse is public enough.
- **Rora friends only** — a fixed post-specific limit for accepted friends that can still be narrowed by a stricter Verse setting.
- **Only me** — owner-only post projection.

Disabled choices now explain the specific Verse constraint rather than repeating a generic broader-access warning.

## Scope and compatibility

- Existing database values and request/response payloads remain unchanged: `inherit | public | friends | self` at the API and `public | friends | self` in publication storage.
- `follows_verse_visibility` remains the inherited-versus-fixed authority.
- No database migration or live-data mutation was needed.
- Verse preview/runtime access remains independent of profile privacy; this change governs the Verse's Rora Main profile-post projection and its engagement endpoints.

## Status

- Fixed: overlay terminology and option differentiation.
- Fixed: profile-first enforcement on direct Profile Verse engagement.
- Fixed: Friends versus Private overall profile semantics.
- Fixed: cross-surface suppression for owner-only profiles in Friends Corner and Friend Activity.
- Partially fixed: none.
- Deferred: none within the scoped Profile Verse-post privacy model.
- Audit mismatch: the historical 2026-08-24 implementation report retains the old option names as a record of that release; this report supersedes those labels.

## Verification

- `node tests/profileVersePrivacy.contract.mjs` — passed.
- `node tests/profileVerseLibrary.contract.mjs` — passed.
- `npm run test:settings` — passed, 75/75 settings checks plus inbox and profile-activity privacy contracts.
- `node tests/mainFeedReliabilityContract.mjs` — passed.
- `npm run check:syntax` — passed across the backend syntax manifest.
- Focused frontend ESLint for `ProfileVerseLibrary.jsx`, `ProfileSection.jsx`, and `settingsRegistry.js` — passed with zero warnings.
- Frontend Vite production build — passed, 2,429 modules transformed. Vite retained its existing large-chunk advisory.
- `git diff --check` — passed.

The broad legacy `npm test` confidence script remains red for two pre-existing repository-layout assertions: it expects `backend-logic/migrations/` and `backend-logic/migrations/016_rora_rls.sql`, neither of which exists in this worktree. Its other 7 checks passed. This privacy change does not touch migration layout and required no migration.
