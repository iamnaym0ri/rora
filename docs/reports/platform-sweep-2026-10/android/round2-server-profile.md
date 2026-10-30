# Round 2 — exact held-text source incorporation and Main profile receipts

Task android-incorporate-server, execution android-mvuckmsm-ijdzx.a1; causation #1288 / d95aa34e-d705-4b07-ac1f-055ec11f1faf. Client base `426e65d0d89a4fc17af417dea3d977dcd71eb34a` (#1295), server input `f8835044db98f8925e3aa102fede24ea601a6e4e`. Source is this containing merge commit on `android/platform-sweep`.

**Proposed state:** PS-SAFE-API-011 stays **open P0**; PS-3.04 stays in_progress. Exact server .4 source is incorporated and the Main profile metadata/read client facet is implemented and fixture verified. This is `client-work`, not a complete candidate or a server review-pass. Criterion: Apple App Review Guidelines 1.2 / Google Play UGC pinned 28 October 2026; ASVS 5.0.0 L2 for session/recovery boundaries.

## Incorporation and review limits

Start check confirmed #1295 already published. Fetched f8835044 from the remote and merged it without conflict. Backend, admin, shared/legal, embed-worker and server reports equal that exact source; iOS equals the client base. Android authored only shared-client code, fixtures and its reports. Server migration11 and its proofs are imported records, not a migration authored or applied by Android; application remains server release work under the owner's grant.

Grouped updates #1293/#1294 were read once. The iMac accepts Main operation GET and ordinary never-released withdrawal as bounded subsets. It still requires R1 truthful cancellation/unknown-503 handling, R2 durable outcomes instead of stale native replay, R3 native final-status lookup and complete field receipts, and R4 preserved final context. Earlier accepted subsets carry. No whole-source pass or live behavior is inferred from the merge. Source contract .4 remains a fixture until released.

Main/comment operation GET adaptation was already completed in #1295 and carries unchanged; 13 of this turn's Node tests check it against the merged client tree. No new withdrawal UI or same-key native edit replay was enabled: #1293 gives concrete fixtures where cancellation discards a committed result and retry overwrites a newer edit. The next server source must resolve those semantics before safe recovery can be completed. This is an agent-resolvable limit, not an owner blocker.

## Client behavior

`src/platform/profileHeldSave.js` validates Main profile hold receipts against the signed-in profile and submitted fields. Only biography may be held; the known image URL fields may appear in notApplied. Unknown fields, duplicate fields, missing metadata, wrong targets and impossible media holds preserve the draft. A deliberate URL clear must be accounted for too: the current server can omit it, so the client rejects the incomplete acknowledgement instead of reporting success. Normal 200 responses retain the existing success path.

`src/main/sections/ProfileSection.jsx` no longer treats 202 as “Profile visuals updated.” It keeps the editor and current URL/file selections, shows the held result, and prevents another save while an own hold or failed hold read remains. Session generation and editor lifetime fence late acknowledgements. Ordinary unusable-file refusal retains its existing cleanup and accurate copy.

`src/main/components/ProfileSaveReview.jsx` renders fixed labels for heldFields/notApplied, with a guidelines visit that keeps the editor mounted. Initial/reopened editors read the caller's own profile holds. The explicit check uses **GET `/rora/main/held-text/:heldId`** and validates the held ID/profile; terminal status triggers authorized list/profile reads, never a fabricated update or a replay. Copy does not claim that a potentially uncertain release wrote nothing. No withdrawal mutation was added.

The selected URL draft remains in the open editor, including during a guidelines round trip or a late response. This change does **not** add durable URL-draft storage across a page reload. Reload discovers server-held text/field metadata; it cannot reconstruct image URLs excluded from the server's held write. Reader and Verse profile metadata handling remain separate client work.

## Verification

- I / Node: **17 tests passed** (4 new Main profile receipt tests plus 13 existing held identity/operation tests). Includes deliberate empty clears, media refusal, incorrect fields/targets, strict held-ID status and ordinary saves.
- I / Chromium actual Main ProfileSection: **53 assertions passed**, with **0 external and 0 real API requests**. Desktop/mobile presentation, CSRF/credentials, direct holds, list reload, held-ID status, malformed metadata, wrong profile/held ID, decisions, preserved newer typing, guideline return, ordinary saves/refusals and retired-session late replies are covered. Only local canary text and a generated solid-colour SVG were used.
- The initial fixture lacked synthetic CSRF metadata; the network guard blocked local `/rora/main/csrf` bootstrap requests. Adding the same fixture-only metadata convention as the other fixtures resolved it. Production CSRF behavior was not changed. The final run records zero such requests.
- C / source: 7-file lint has zero errors and zero new warnings. One existing ProfileSection geometry-ref cleanup warning is reproduced against exact base426e65d0 using stdin lint; it is unrelated to this change. Diff checks pass. `verify.mjs --staged` checks 9 exact source/test hashes, server territory identity, the merge input, previous handoff hashes, original12 untracked entries and all guards. Backend vitest/Supabase dependencies are absent here; the author/reviewer backend results are carried as provenance, not claimed as rerun.
- P2 / physical, D / local DB, O / deployment or owner acceptance: none newly claimed. The phone was untouched. No new install, ordinary build, AAB, environment change or production write.

Legal guard correctly rejects the same three existing bindings: Auth.jsx, Login.jsx and main/utils/oauthErrorCopy.js. The one cumulative legal-binding-request.json is byte-unchanged and is sent only with the candidate. No intermediate refresh requested. `activationAllowed=false`; all three Vercel deployment guards remain false. check_go allowed the local fixture serve. Owned browser/Vite4232 were closed after verification.

## Next steps

Continue the remaining 011 clients (Reader/Verse profiles, ChatBlock/tablet, Channel Hub, Main Look Into/Verse DM and legacy comments). Native edit operation IDs and exact final recovery remain tied to the corrected server contract; do not replay an old edit as though idempotency were proven. The server also owes complete context-filtered/paginated held reads and parent thread context for Main edits. Then cumulative client review, candidate-only binding refresh/ordinary build, and fresh-preservation physical proofs. Do not repeat Release1 upload/cleanup.

MAIN UI TOUCHED: owner-approved 011 Main profile held-field/not-applied review section, own reads, conservative save/error handling and late-response isolation. SWEEP-SOCIAL ledger delta: zero. Android findings and ledger bytes unchanged. Skills used: playwright. No subagents.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at this containing merge commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-server-profile.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-server-profile/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
