# Channel Hub Corrective Report Pass — 2026-05-19

## Source

- Authoritative input: `docs/parkingLot.md`, REC/CH-001, dated 2026-05-19.
- Scope executed against the Channel Hub recipe surface under `.verse-surface[data-region-policy="four_region_chat"]`.
- Backend schema, new endpoints, and new tables were not introduced.

## Fixed

- Header banner now renders as the first child of `.v-verse-strip` via `.v-verse-strip-banner`, with full-strip absolute positioning, scrim, image URL priority, and deterministic fallback gradients.
- Header controls now use the requested glass treatment, with Invite as the only solid primary. The Owner caret was removed, the account chip now includes name plus role, and the mobile drawer overlap from the `Add banner` chip was corrected.
- Overlay token cascade was forwarded to the overlay root/panel with `data-region-policy="four_region_chat"` and inline token forwarding from the active recipe scope. `.v-sheet-btn.primary` now reads `--rora-accent`/`--rora-accent-ink`; the mint fallback was removed.
- Channel Hub default surfaces now use layered `--rora-bg-base`, `--rora-bg-rail`, `--rora-bg-stage`, and `--rora-bg-elevated` tokens instead of all-black defaults.
- Subaccount overlay opens in read mode by default for all entry points. Self-edit now requires the footer `Edit account` action.
- `creator_card` read mode now renders banner band, identifier copy chip, avatar overlap, display name, handle, role chip, optional bio/links, and metadata rows.
- Account editor now has dirty-state save gating, display/bio counters, single avatar rendering, banner preview controls, link cap display, and read-only metadata.
- Member rail now reads `Members · n`, removes the bottom invite tile, uses the inline empty-state invite link, pins/styling the current user row, and keeps presence truthful.
- Suggested channels now render collapsed by default behind a disclosure row.
- Composer placeholder changed from `Start Yapping` to `Message #channel-name`.
- Room rail lock styling was reduced to a red dot, ok service status is hidden, and hover no longer uses a dashed/tinted treatment.
- Customize Design sheet is grouped into Theme, Layout, and Identity sections, with styled selects and curated accent swatches plus a custom path.
- Channel Hub variants now emit distinct shell composition from the compiler: rails, top tabs, channel pills, bottom tabs, and rails-dense. New frontend primitives were added for top tabs, channel pills, and bottom tabs.
- Follow-up merge-readiness pass fixed variant compilation and viewport fit:
  - `variantKey` is now threaded into the Channel Hub message-route compiler, so all five variants compile instead of throwing `ReferenceError`.
  - Runtime `navigationModel` now follows the structural variant skin instead of a visual design-token fallback.
  - `ChatHubLayout` now sizes columns from mounted regions and structural skin, preventing hidden right-column tracks on Study / Project and Friend Group variants.
  - Channel Hub topbar/footer/tabs blocks now receive the same no-card reset as rail/left/center/right blocks.
  - Mobile topbar controls now collapse to the clean compact set, preventing horizontal escape on Friend Group.

## Partially Fixed

- The report calls for exhaustive manual/computed-style verification across all shell and overlay breakpoints. I verified build/runtime through the existing mocked Playwright gates and targeted mobile/tablet drawer tests, but did not perform a manual DevTools computed-style pass for every acceptance criterion.
- Command panel polish was improved indirectly by returning the command trigger to the strip, but the older command panel CSS still has legacy unscoped rules and was not fully rewritten to the §7 visual spec.

## Deferred / Audit Mismatches

- The stale visual-suite assertions that conflicted with REC/CH-001 were updated:
  - member-rail duplicate invite tile is now asserted absent,
  - suggested channels are asserted collapsed until disclosed,
  - pinned strip positive coverage now runs with the Study / Project variant flag.
- `npm run lint` still fails on pre-existing unrelated files (`grunge/AestheticProfileExpandedBlock.jsx`, main feed/profile/verse sections, `verseContext.js`, `vite.config.js`, etc.). A targeted lint pass over touched frontend files has no errors and one existing Fast Refresh warning in `actionSheetBlock.jsx`.
- `docs/parkingLot.md` was already modified from the older blueprint into REC/CH-001 before this pass; it was not edited by this implementation pass.

## Verification

- `npm run build` in `rora-frontend`: passed.
- `npm run check:syntax` in `backend-logic`: passed.
- `npx eslint` over touched frontend files: passed with one Fast Refresh warning in `actionSheetBlock.jsx`.
- Full `npx playwright test tests/visual/channel-hub.spec.ts`: 46 passed, 4 skipped, 7 failed before the mobile drawer overlap fix. The failures included three now-fixed drawer timeouts and three stale contract assertions listed above.
- Targeted post-fix Playwright run:
  - `tests/visual/channel-hub.spec.ts:322`: passed.
  - `tests/visual/channel-hub.spec.ts:665`: passed.
  - `tests/visual/channel-hub.spec.ts:692`: passed.
  - `tests/visual/channel-hub.spec.ts:1436`: passed.

## Merge-Readiness Recheck

- `npm run build` in `rora-frontend`: passed on 2026-05-19.
- `npm run check:syntax` in `backend-logic`: passed on 2026-05-19.
- Compiler smoke for all Channel Hub variants (`public_community`, `private_club`, `creator_fan_hub`, `friend_group`, `study_project_group`): passed; each emitted the expected shell features and navigation skin.
- Compiled-variant geometry audit across all five variants: passed, 5/5. The audit checked region overlap, topbar child escape, tab/rail/stage overlap, and horizontal overflow.
- Full Channel Hub Playwright suite: passed, 53 passed / 4 skipped in `tests/visual/channel-hub.spec.ts`.
