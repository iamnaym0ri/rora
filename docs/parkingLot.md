```text
Claude Commander Script — MainShell + Verse Priority + Navbar Search (E2E Verification Pass)

Mission:
Verify Codex’s MainShell work end-to-end (DB → backend → frontend behavior), identify any missing pieces, drift, or security regressions, and produce a crisp PASS/FAIL report with exact fix list (if needed). No feature creep.

You are verifying TWO workstreams:
1) Default Verse Priority + Pin Workbench alignment
2) Navbar search results upgrade (Users + Verses), including privacy gating + friend request action + verse GIF cards

You must assume:
- Code may compile but still be behavior-wrong in production.
- Some endpoints may differ between local and prod.
- Your output is a verification report + a short fix plan if anything fails.

--------------------------------------------------------------------
0) PRE-FLIGHT (MANDATORY)

0.1 Confirm environments (do not assume)
- Identify PROD backend URL and confirm requests hit it.
- Identify PROD frontend URL.
- Identify Supabase project used by prod.
- Confirm whether you are running local backend for testing and whether it matches prod commit.
Deliverable: “Targets” section listing URLs + which env each test used.

0.2 Pull the exact touched files list and skim diffs
Backend files referenced by report:
- backend-logic/roraArch/services/recommendationService.js
- backend-logic/roraArch/models/verseHubModel.js
- backend-logic/roraArch/services/verseHubService.js
- backend-logic/roraArch/contracts/profileVisibility.js
- backend-logic/roraArch/services/identityService.js

Frontend files referenced by report:
- rora-frontend/src/main/MainShell.jsx
- rora-frontend/src/main/MainContent.jsx
- rora-frontend/src/main/sections/FeedSection.jsx
- rora-frontend/src/main/messages/MessagesSection.jsx
- rora-frontend/src/main/sections/VersesSection.jsx
- rora-frontend/src/main/sections/OverviewSection.jsx
- rora-frontend/src/main/utils/versePriority.js
- rora-frontend/src/main/main.css
- rora-frontend/src/main/verseSettings/hooks/useJoinedVerseList.js

Deliverable: “Change surface map” summarizing what changed and where it can break.

--------------------------------------------------------------------
1) WORKSTREAM 1 — DEFAULT / FAVOURITES / PINNED PRIORITY (END-TO-END)

Goal:
Priority model must be consistent everywhere:
With default: default -> favourites -> pinned -> remaining
Without default: favourites -> pinned -> remaining
No duplicates, no missing verses, stable ordering.

1.1 Backend ordering verification (recommendation snapshot)
- Call the hub endpoint used by Main (`GET /rora/main/verses/hub` or whatever is active in prod).
- Verify returned joined lists and any “subaccountPanel/joinedVerses” arrays follow canonical ordering.
- Confirm default marker is correct and pinned flags match.
- Confirm favourites are reflected correctly if backend supports them.
Evidence needed: sample response excerpt showing ordering + flags.

1.2 Mirror hardening verification (server-side flags)
- Trigger default verse set/unset and pin/unpin using the real endpoints:
  - POST /rora/main/verses/subaccounts/default
  - POST /rora/main/verses/subaccounts/pin
  - POST /rora/main/verses/favourite (if used)
- Verify:
  - response OK
  - subsequent hub/joined-list responses reflect changes immediately
  - subaccount table flags mirror settings state (default/pin) reliably
If any endpoint silently fails, mark FAIL.

1.3 Frontend priority consistency checks (cross-surface)
On the running frontend (local against prod backend OR full prod):
- Confirm ordering is identical in:
  - MainShell workbench strip
  - Verses hub carousel ordering
  - Overview verse selection default-first
  - Messages Look Into default-first grouping
  - Verse Settings joined list ordering
Deliverable: checklist results + notes about any divergence.

1.4 Pinned Workbench behavior
- Verify workbench appears on feed/messages/verses/overview.
- Verify pinned chips order persists and matches settings.
- Verify clicking a chip enters the correct verse.
- Verify “Default” label appears only when pinned verse == default verse.
- Verify “Manage” opens correct settings drawer/page.
- Verify responsive layout does not break or overflow.

1.5 Feed default-priority blending
- Confirm blending pattern D,D,D,O,O is actually applied, not only declared.
- Verify it does not duplicate packets or drop packets when appending pages.
- Confirm “default verse” packets are correctly identified (ensure verseKey match logic is correct).
Deliverable: one short proof (log or reasoning from code + quick runtime sample).

1.6 Messages Look Into auto-open logic
- Confirm Look Into does NOT auto-open a thread when:
  - active look-into thread exists already
  - there are zero previewable threads
- Confirm it DOES auto-open when entering Look Into with no active look-into thread and at least one previewable thread exists.
- Confirm it prioritizes the default verse’s threads first.
Deliverable: PASS/FAIL with edge-case notes.

--------------------------------------------------------------------
2) WORKSTREAM 2 — NAVBAR SEARCH (USERS + VERSES)

Goal:
User search must enforce privacy correctly.
Verse search must be fast, as-you-type, and show GIF-backed verse cards.

2.1 Backend privacy contract verification (pullUser / visibility)
- Confirm production profile visibility rules:
  - public: openable
  - private: friend-gated, not openable unless friends
  - self: openable
- Verify identityService / pullUser returns:
  - profileVisibility
  - isPrivate
  - isFriend
  - requestState
  - canOpenProfile
Test matrix (must run):
A) public + not friends
B) private + not friends
C) private + already friends
D) private + outgoing request pending
E) private + incoming request pending (if model supports)
Deliverable: results table with expected/actual fields.

2.2 Frontend user search behavior verification
- For public users (or friends):
  - row is clickable
  - hover highlight appears
  - clicking opens profile overlay
- For private non-friend:
  - row is NOT clickable
  - only “Send Friend Request” button is clickable
  - clicking sends request, closes dropdown, shows toast
  - result should become “Requested” without allowing open (if requestState updates locally)
- For pending states:
  - outgoing pending -> disabled “Requested”
  - incoming pending -> show “Accept” or clear behavior (depending on implementation); at minimum do not allow profile open if not friends.
Deliverable: PASS/FAIL on each case.

2.3 Friend request path verification
- Confirm the navbar uses the correct endpoint (report says /rora/main/notifications flow).
- Confirm it respects friendRequestPolicy enforcement (new backend setting):
  - If target user has policy “none” → request fails with 403 and toast shows message.
  - If “friends_of_friends” → enforce adjacency.
Deliverable: test results for at least one blocked scenario.

2.4 Verse search behavior verification
- Switching to verse mode:
  - results show as-you-type without full-name requirement
  - ordering stable: best match then alphabetic
  - cards use GIF backgrounds (ensure assets exist and paths resolve in prod build)
  - clicking card navigates into verse successfully
- Confirm no user-search-only privacy rules bleed into verse search UI.
Deliverable: PASS/FAIL + any missing assets list.

2.5 Performance sanity
- Ensure verse search does not spam backend on every keypress if results are metadata-local.
- Ensure user search throttles/debounces sufficiently to avoid request spam.
Deliverable: network-tab snapshot notes (qualitative is fine).

--------------------------------------------------------------------
3) SAFETY / REGRESSION CHECKS (MUST RUN)

3.1 Dirty files warning
- Verify dirty files noted in report are unrelated or are committed intentionally.
- If LeaveVerseModal changes exist unintentionally, flag.

3.2 Authorization checks
- Ensure none of the new endpoints allow unauthenticated calls.
- Ensure private profile gating cannot be bypassed by clicking user search rows.

3.3 Error handling checks
- For gear drawer setDefault/pin/favourite actions:
  - confirm errors surface via toast
  - confirm UI state does not silently desync if backend rejects
- For navbar send request:
  - confirm failure toast and no UI stuck loading state.

--------------------------------------------------------------------
4) OUTPUT REQUIREMENTS (FINAL REPORT FORMAT)

You must output a report with:

A) Targets tested (prod vs local)
B) Workstream 1 results:
   - backend ordering PASS/FAIL
   - mirror behavior PASS/FAIL
   - cross-surface ordering PASS/FAIL
   - workbench PASS/FAIL
   - feed blending PASS/FAIL
   - messages auto-open PASS/FAIL
C) Workstream 2 results:
   - backend pullUser fields PASS/FAIL
   - user search privacy gating PASS/FAIL
   - friend request path PASS/FAIL
   - verse GIF search PASS/FAIL
   - performance sanity notes
D) Issues found:
   - severity (blocker/high/medium/low)
   - exact file(s)/function(s)
   - exact fix suggestion (minimal patch)
E) GO / NO-GO recommendation for pushing/deploying (based on blockers only)

If everything passes:
- Explicitly declare “GO” and list only optional improvements (no mandates).

End.
```
