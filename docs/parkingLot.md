```text
Codex Commander Script — Settings Final Nail + Beta-Readiness Deep Scan (Pre-Push)

Mission:
1) Finish the “final nail” tightening pass for Main Settings + Verse Settings Root.
2) THEN run a deep scan across frontend + backend + DB contracts (code-level) to judge if Settings is truly “beta-ready” as a platform control plane.
3) Produce a brutally clear readiness report: what’s done, what’s missing, what’s risky.

Hard rules:
- Do NOT invent new settings keys during the tightening pass.
- Do NOT add direct Supabase client access to unrestricted tables.
- All settings persistence remains behind backend endpoints (cookie-session auth).
- If required endpoints/infra are missing, STOP implementation and output a Missing Infra Report.

------------------------------------------------------------
PHASE 0 — PRE-FLIGHT (MANDATORY)

0.1 Confirm backend routes exist in code (and are mounted under /rora/main):
Main Settings:
- GET  /rora/main/settings
- PATCH /rora/main/settings
- POST /rora/main/settings (fallback)

Verse Settings Root:
- GET   /rora/main/verses/settings-root
- PATCH /rora/main/verses/settings-root
- GET   /rora/main/verses/joined-list
- POST  /rora/main/verses/leave

Blocks:
- GET    /rora/main/settings/blocks
- POST   /rora/main/settings/blocks
- DELETE /rora/main/settings/blocks/:targetUserId

Gear Drawer:
- POST /rora/main/verses/subaccounts/default
- POST /rora/main/verses/subaccounts/pin
- POST /rora/main/verses/favourite

0.2 Confirm frontend call sites:
Main settings page uses /rora/main/settings
Verse settings root uses /rora/main/verses/settings-root + joined-list
Gear drawer uses joined-list (or at least does not hard-depend on /verses/hub)

If any mismatch:
- STOP and write “Contract Mismatch Report” with file paths + expected vs actual.

------------------------------------------------------------
PHASE 1 — FINAL NAIL IMPLEMENTATION (TIGHTENING PASS)

1) Override delete/reset semantics (must be explicit and safe)
Current risk:
- overrides can be written, but no safe delete/reset UX exists
- users can’t undo per-verse overrides properly

Preferred contract: PATCH supports delete via null leaf
Example:
{ verseOverrides: { aesthetics: { privacy: { allowDMs: null } } } }

Backend required behavior:
- detect null leaf values in verseOverrides
- delete that leaf from stored JSON
- if verseOverrides[verseKey] becomes empty, delete the verseKey object
- verseOverrides[verseKey]=null deletes entire override set for that verse
- still enforce joined-only verse key invariants

Frontend required behavior:
- add “Reset override” control per override row (sends null leaf)
- add “Reset all overrides for verse” (sends verseOverrides[verseKey]=null)
- after reset, confirm UI reflects deletion without requiring page refresh

If backend validator prevents null:
- STOP and output “Override Delete Blocker Report”
- propose a dedicated DELETE endpoint as fallback, but do not implement both paths.

2) Joined-only guardrails in UI (avoid invalid values)
Even if backend rejects invalid:
- UI should not allow or encourage invalid verse keys.

Main Settings:
- remove free-text fallback for defaultVerse / pinned / favourites
- only allow selecting from joined verses list
- if joined empty, show “Join a verse first” placeholder

Verse Settings Root:
- overrides must only list joined verses
- after leaving a verse:
  - remove from joined list
  - remove from overrides candidate list
  - remove from pinned/default/favourites UI representations (after server confirms)

3) Gear drawer improvements
- Switch gear drawer fetch to GET /rora/main/verses/joined-list
- Ensure action calls show success + failure toasts
- Add empty joined state UX (“No joined verses yet” + button to go to Verses section)
- Avoid /verses/hub in drawer (drawer doesn’t need snapshot compute)

4) Main Settings UI polish (match Rora Main)
- keep near-black surfaces, thin borders, no gradients
- consistent control sizing + row alignment
- sticky rail + sticky footer
- backend validation errors:
  - top banner list
  - row-level highlight + inline errors
- discard truly resets to server state
- save only sends dirty sections, preserves draft on partial failure

5) Safety sanity check (do NOT skip)
- confirm settings UI does NOT import supabase client for data
- confirm no direct PostgREST calls to unrestricted tables exist in settings flows
If found:
- STOP and output “Direct DB Access Risk Report” with file paths.

------------------------------------------------------------
PHASE 2 — VERIFICATION (MUST RUN BEFORE DEEP SCAN)

A) Local functional smoke (manual/dev):
- /settings: change privacy.friendRequestPolicy, save, reload, persists
- /settings: toggle showOnlineStatus, save, verify presence hides elsewhere
- /settings: disable recommendVerses, save, Verse hub shows disabled state
- /verse-settings:
  - write an override, save, reload, persists
  - reset override, save, reload, override removed
  - leave verse, confirms removed from joined list and no longer selectable in overrides

B) Network contract verification:
- PATCH /rora/main/settings returns { settings, meta:{version,updatedAt,source} }
- PATCH /rora/main/verses/settings-root returns { verseSystem, verseOverrides, meta }
- POST /rora/main/verses/leave returns ok and joined-list updates

C) Build:
- npm --prefix rora-frontend run -s build
- npm --prefix backend-logic run -s check:syntax

If any fail:
- STOP and write “Push Blocker Report” with exact failing step and why.

------------------------------------------------------------
PHASE 3 — BETA-READINESS DEEP SCAN (ANALYSIS-FIRST, NO GUESSING)

Goal:
Determine if Main Settings + Verse Settings Root are “beta-ready as a real platform”.
This is not just “UI exists”. It’s: do settings actually govern behavior, cover critical controls, and have safety scaffolding.

You must perform a deep scan across:
- frontend surfaces
- backend enforcement paths
- DB contracts and invariants (code-level, since you cannot inspect live DB here)

Output must be evidence-based: cite file paths + functions + endpoints.

3.1 Inventory: Settings surfaces and their purpose
Identify and summarize:
- Main Settings (/settings): platform-wide settings, enforced toggles, privacy/notifications, intelligence
- Verse Settings Root (/verse-settings): verse-system global preferences + per-verse overrides + leave + blocks
- Gear drawer: quick verse actions (default/pin/favourite), should be lightweight, error-safe

3.2 Settings Governance: Schema + validation
Confirm:
- main settings schema exists (allowlist, types, enums, versioning)
- verse root settings schema exists (allowlist, types, enums, versioning)
- patch validators reject unknown keys and wrong types
- settings migrations exist (or version stamping exists)

If missing:
- mark as “NOT beta-ready: governance gap”

3.3 Enforcement Deep Scan (critical)
Build an enforcement matrix with “stored vs enforced” for ALL critical settings.

You MUST scan and confirm enforcement for:
Main privacy:
- friendRequestPolicy (block requests, fof checks)
- showOnlineStatus (presence hidden to others)
- profileVisibility enforcement (private/friends/public gating)

Notifications:
- friendRequests gating (inbox events)
- mentions gating (like/comment emits)
- directMessages gating (content shared, DM-related emits if any)
- verseActivity (either wired or clearly “not implemented”)

Security/trust:
- blocks system: block list endpoints + enforcement in:
  - friend requests
  - DMs
  - look-into / verse messaging bridge
  - inbox emits
  - presence/profile surfaces
- leave verse: creates deactivated state + 30-day retention + purge job path
- deletion/data retention: confirm semantics are clear and not ambiguous

Verse system controls:
- recommendation toggles (enabled/explain/useTaste/useSimilarity/useMomentum/useFriendSignals)
- data permission toggles (allowPersonalization/allowTasteLearning/allowCooccurrenceLearning)
- override applicability and invariant enforcement (joined-only)

Also confirm:
- recommendation cache invalidation happens on:
  - main settings updates
  - verse root settings updates
  - default/pin/favourite actions

If any setting is stored but not enforced:
- classify as “beta-ready risk” unless it’s intentionally hidden.

3.4 Feature completeness vs beta expectations
Based on earlier reports, assess these “beta critical” controls:

Must-have (beta):
- Blocks (block/unblock + enforcement)
- Leave verse (deactivate + retention + purge)
- Privacy basics (friend request policy + online status + profile visibility gating)
- Notification gating for the categories you actually emit today
- Recommendation personalization controls (at least enable/explain toggles, plus verse root gating if exposed)
- Clear error UX (validation errors shown, no silent failures)

Nice-to-have (not required for beta, but note as gaps):
- Mute, report, spam controls
- Session/device management, revoke sessions
- Data export/delete requests
- Fine-grained notification channels (push/email/quiet hours)
- Accessibility + localization
- Audit log of setting changes

You must classify as:
- “Beta-ready” if all must-haves are implemented + enforced + UI works
- “Beta-ready with known gaps” if must-haves are done but several nice-to-haves missing
- “Not beta-ready” if any must-have is missing or unenforced

3.5 RLS / DB exposure risk scan (important)
Even if RLS is off for most tables:
- confirm frontend never accesses those tables directly
- confirm settings endpoints rely on backend auth only
- confirm no accidental Supabase client usage in settings flows
- confirm realtime only applies to messaging tables and is gated

If you find any path that exposes unrestricted tables directly from frontend:
- mark as “NOT beta-ready: security risk”

3.6 “Truth Summary” deliverable
Output:
- a “Beta Readiness Verdict” (one of the 3 above)
- a list of MUST FIX before beta launch (if any)
- a list of OK TO SHIP gaps (nice-to-have)
- a recommended next phase roadmap (short)

------------------------------------------------------------
PHASE 4 — FINAL OUTPUT (REQUIRED)

Codex must output a single final report:

A) Final Nail Implementation Summary
- what changed (files + behavior)
- override reset semantics (examples)
- joined-only UX guardrails
- gear drawer endpoint switch confirmation

B) Verification Results
- smoke checks pass/fail
- build pass/fail

C) Beta Readiness Deep Scan
- governance status
- enforcement matrix
- must-have coverage
- security exposure scan
- verdict (Beta-ready / Beta-ready with gaps / Not beta-ready)
- next actions list

End.
```
