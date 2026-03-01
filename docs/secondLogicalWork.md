# Claude Code Prompt

## Rora Main Redesign - Light Backend Prep Pass Before Final Codex UI Pass

Execute a **small, bounded backend/domain prep pass** for the Rora Main redesign.

This is not a full second foundation pass.
This is not a major architecture rewrite.
This is a **high-leverage, low-sprawl prep pass** meant to reduce ambiguity and cut down the later Codex workload.

Focus on the smallest set of backend/domain tasks that the final UI-heavy redesign pass would otherwise have to invent mid-flight.

---

## Scope

Target:

* `roraArch`
* minimal contract/model/service work
* minimal DB additions only if clearly needed
* optional light frontend contract mirror updates only if needed for later consumption

Do not do:

* final UI transformation
* broad Verse work
* full VC foundation pass
* full presence/connector deepening
* broad profile aggregation expansion
* broad architecture changes
* anything likely to turn into a long-running expedition

Keep this pass tight and bounded.

---

## Absolute constraints

* preserve `roraArch` = Main, `verseArch` = Verse
* do not import or render Verse components in Main
* do not destabilize Aesthetic Verse
* touch Verse only if absolutely necessary and boundary-safe
* do not reopen settled architecture
* optimize for later Codex execution speed

---

## Primary objectives

### 1) Build the Main saved-content domain

This is the highest-value missing backend piece.

Implement a real saved-content backend/domain for Main that supports:

* save / unsave
* saving Main-native content
* saving joined-verse content packets by origin/content identity
* retrieval for profile “Saved” surface later
* preserving enough origin metadata for future verse-native rendering in Main
* privacy compatibility with the existing rule that saved content is visible to friends by default and can later be made private/self-only

Requirements:

* do not store raw Verse UI
* store normalized content identity + source metadata
* expose clear `/rora/main` endpoints for:

  * toggle save
  * fetch saved content
* keep the design simple and future-safe

---

### 2) Build the Friends Corner backend contract

Implement the backend contract for the feed’s right-side Friends Corner.

It must support:

* friend list rows
* unseen Main-native activity count per friend
* latest unseen activity summary
* expandable older Main-native content grouped by date
* empty state when a friend has never posted on Main
* no joined-verse content mixed into this surface

If viewer-specific seen/unseen tracking is required, implement the minimal correct backend structure now.

Keep this Main-native only.

Expose a clean `/rora/main` endpoint (or endpoints) that the later UI pass can consume directly.

---

### 3) Tighten joined-verse content packet contract for real UI use

The packet contract already exists. Tighten it enough that the final UI pass does not have to guess.

Ensure joined-verse feed packets cleanly support:

* pagination cursor usage
* save action metadata
* navigation/deep-link metadata
* author/origin identity metadata
* render selection metadata
* any fields the later UI pass would otherwise awkwardly infer

Do not redesign the whole packet system.
Just make it execution-ready for the final feed implementation.

---

### 4) Strengthen browse-mode verse stats contract

The redesigned Verse Hub browse mode needs better data for the lower-right stats/details box.

Add or tighten a clean backend contract for browse-mode verse stats, including practical V1 fields such as:

* public likes
* member counts
* reasonable traffic/activity-style metrics if available
* clear/fallback-safe metadata for description and browse display

Do not invent impossible analytics.
Use available data coherently and make the contract explicit.

This should plug into the existing verse metadata / browse / hub structure rather than becoming a parallel system.

---

### 5) Add lightweight confidence checks for the new work

Add the lightest useful confidence floor for the work above.

Cover at least:

* saved-content domain existence / route wiring / contract expectations
* friends-corner contract existence / shape
* packet contract fields needed for save + nav + rendering
* browse-mode stats contract existence / shape

Do not build a giant test system.
Just add enough confidence that the final Codex pass can trust the backend rails.

---

## Explicitly out of scope

* final UI implementation
* full profile redesign backend
* full connector implementation
* full presence implementation
* full VC/call session modeling
* broad Verse integration expansion
* large migration or architecture changes

This pass should stay compact.

---

## Success criteria

After this pass:

* Main saved-content backend/domain exists
* Friends Corner backend contract exists
* joined-verse packet contract is more execution-ready
* browse-mode verse stats contract is more execution-ready
* small confidence checks exist for the above
* later Codex pass can focus more on UI and final integration, with less backend invention

---

## Required final report

Return a concise implementation report with:

1. saved-content work completed
2. friends-corner contract work completed
3. joined-verse packet tightening completed
4. browse-mode stats work completed
5. new endpoints/tables/contracts added
6. confidence checks added
7. what the later Codex pass can now consume directly
8. what remains intentionally deferred

Keep the report implementation-specific and compact.

---

## Final directive

Do a small, high-leverage backend prep pass.

Reduce ambiguity.
Reduce later Codex backend invention.
Do not sprawl.
Do not overbuild.
Leave the final UI-heavy redesign pass with clearer rails and less friction.
