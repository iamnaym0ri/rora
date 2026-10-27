# ios-review: the iMac's final ios-source `95ae9d77` (27 Oct 2026)

**Task:** `server-review-ios`, exec `server-mvqkizuo-ki3bc`. **Input:** iMac #996, ios-source `95ae9d7773d0976f60ff0b2d3794b7c57fe8d3be` (parent `abe499e2`). The coordinator asked for a delta-only review, with no phone and no rerun.

**Verdict: review-pass** on `95ae9d77`.
- The native tree is unchanged and equal to the client.
- Attributions are correct, and the preservation exception is the unchanged policy.
- My server reading of CP09-IOS-STATEMENT-01 confirms it is **client state, with no server read lag**. It also shows the defect is **wider on the real API** than in the fixture (§4), so android's fix must use the right field. That is a shared-client finding for android's candidate, not a native one.

## 1. Native tree

| Commit | `rora-frontend/ios` | `rora-frontend/android` |
|---|---|---|
| `95ae9d77` (final ios-source) | `3c19c167` | `406850ec` |
| `abe499e2` (parent) | `3c19c167` | `406850ec` |
| client `ce76bc7f` | `3c19c167` | `406850ec` |
| client `3c5c32d3` | `3c19c167` | `406850ec` |

`abe499e2..95ae9d77` changes **482 files, all under `docs/`**: the iMac's stage-2 reports and evidence (480), its context file and its index section. **No native or product file changed.** The iOS native contribution assembled into R2 is the tree `3c19c167`, which is byte-identical to the client candidate's.

## 2. Attributions

- **Server proofs are cited as carried, not re-claimed.** The review's "Carried evidence, not rerun" names the iMac's own #977 and #983 reviews with my numbers inside them (PW 109/109, old negative 106/109) next to its own independent alias suite (111/111). It states: "No production SQL or new disposable proof this turn."
- **The setting ledger** (`cp09-iphone-setting-delta.md`) keeps all 142 chains "attributed to the exact server and family tables" (my table at `5f938b1e`). It quotes earlier iPhone cells as historical aggregates, "not endorsed as a new complete setting pass".
- **No source trace is called WORKS.** Every "works" match is the Showcase noun. P2 is defined as an installed isolated fixture whose memory transport "does not establish server authorization or database durability".

## 3. The preservation exception

- **The policy is unchanged.** `rora-frontend/src/platform/recoveryStore.js` (`RECOVERY_TTL = 7 * 86400_000`) is **byte-identical** at R `9a2ca7cc`, the parity tree `01b9bddb`, `ce76bc7f` and `3c5c32d3` (sha `198bf876…`); `browserRecovery.js` is too (`1d9ff5e6…`).
- **How it applies:** on read the store keeps every `action` and `mutation` row and drops only drafts older than 7 days (line 27). So the three failed actions can't be touched by it.
- **The iMac's evidence:** three **empty** drafts expired (two comment/reply rows at 04:18Z before the turn, one message draft at 09:58Z during it) and were pruned at ordinary startup. An in-memory replay of the exact `retainAccount` against the pre-install checkpoint reproduces the observed journal sha `2d1bd4a7…`. Account 28, session, push and the three failed action rows are unchanged; there were 0 mutations.
- **Conclusion: this is the existing TTL, not an agent deletion.**

## 4. Server reading of CP09-IOS-STATEMENT-01

**No server read lag.**
- A canonical `PATCH /verses/:id/admin/config {builder_config:{tagline}}` commits the Config Core revision **and** the projection in one transaction (AdminConfig D1/R1: the fresh read shows the new revision and projection).
- After the one confirmed PATCH, a fresh read returns the new value:
  - the Showcase runtime read's `identity.statement` (`showcaseRuntimeService.projectWallIdentity` reads `ui.subtitle` from the new projection), which is what the wall shows after refresh, as the iMac observed;
  - and the entry's `verse.manifest.builderSurface.tagline`.

**The fault is client state, and wider on the real API than the fixture shows:**
- **The editor reads the wrong field.** `ShowcaseHost.jsx:511` takes the editor's value from `rawPayload.verse.builder_config.tagline` ?? `rawPayload.builder_config.tagline` ?? `''`.
- **That key never exists on the real API.** The real entry response's `verse` is the runtime **projection**, whose top-level keys are `id, previewMode, name, tone, routes, chatRooms, manifest`. It has no `builder_config` (checked on a compiled Showcase projection). The raw tagline is at `verse.manifest.builderSurface.tagline` (`compiler.cjs:1294`).
- **So on the real API the editor opens blank for every Verse.** This has been so since R (the line is identical at `9a2ca7cc`, `755fc050` and `ce76bc7f`). The iMac's fixture shows the old 51 characters only because its synthetic entry response carries `builder_config`.
- **Data-loss risk:** Save isn't disabled when nothing changed, so opening the editor and pressing Save sends `{tagline: ""}` and clears the owner's statement.
- **Do not take the value from the PATCH response's `verse.builder_config`.** `updateVerseAdminConfig` answers `verse: {...updated}`, where `updated` is the re-read `verses` row. For a canonical Verse its `builder_config` is the **frozen pre-cutover column**, so stale. The new value is in that same response at `verse.compiled_payload.manifest.builderSurface.tagline`.
- **A second consumer has the same exposure.** `verseNav.applyVerseUpdate` (used by the Design section) merges `updatedVerse.builder_config` into `rawPayload.verse`. After a Design save the statement editor would then show the frozen value.

**Correct sources for android's fix:**
- **initial value:** `rawPayload.verse.manifest.builderSurface.tagline`. This is the raw tagline, which keeps the blank-means-description distinction; `identity.statement` is the fallback-resolved display text and not the raw value.
- **after a confirmed save:** the response's `verse.compiled_payload.manifest.builderSurface.tagline`, or a fresh entry. Never `verse.builder_config` on a canonical Verse.
- **Save:** consider disabling Save when the text equals the current value.

## 5. Findings

| ID | Severity | What | Owner |
|---|---|---|---|
| **CP09-IOS-STATEMENT-01** | **P2 → proposed P1** (data-loss risk on the real API, pre-existing since R) | Statement editor value from a key the real entry doesn't carry. Blank on open; Save clears the statement. Fix per §4 | android, in the candidate (already batched) |
| SR-ADMINCONFIG-FROZEN-ECHO-01 | P3 (server, outside this review's delta) | `PATCH /admin/config` echoes the frozen `builder_config` column for canonical Verses. Its own audit row already prefers the merged surface. Echoing the effective surface would be a response-contract change after server-complete | **proposed deferred-with-disposition**: consumers read `compiled_payload.manifest.builderSurface`; the coordinator places it |

CP09-IOS-RESOURCE-ENTRY-01 is the iMac's other shared P2. It isn't a server surface and isn't reviewed here.

## 6. Proposed register states

| ID | Proposed |
|---|---|
| ios-source `95ae9d77` | **ios-review: pass** (native `3c19c167` = client) |
| CP09-IOS-STATEMENT-01 | reproduced → **severity raised to P1 (proposed)**, android, with the exact fix sources (§4) |
| SR-ADMINCONFIG-FROZEN-ECHO-01 | reported (P3), proposed deferred-with-disposition |

## 7. Evidence and limits

- **C:** the tree equalities; the 482-path delta; `recoveryStore.js` and `browserRecovery.js` byte equality since R; the routes (`updateVerseAdminConfig`, the entry projection, `projectWallIdentity`) and the client lines.
- **I:** a compiled Showcase projection's shape (no top-level `builder_config`; `manifest.builderSurface.tagline` set).
- **D carried:** AdminConfig D1/R1.
- **Not run:** no phone, no build, no rerun of the iMac's evidence (as instructed). No production access.

**Skills used** (Impeccable `08d5b470`, text only):
- *harden* › "Error states": a blank editor that saves as "clear" is a false current value with a destructive Save. That raised STATEMENT-01's severity.
- *clarify* › "Labels": the raw tagline and the displayed statement (with its description fallback) are different values, and the fix must keep them apart.

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn.`
