# Release 2.2.5 — W-24 public sharing capabilities

Task: PLATFORM-SWEEP r3 / server-fix-continue, server-mw1k6iiv-b2frl.a1.
Base: `44c3c573ec936a3f4ef67ac913d2cd64fe3f5c02`, server-work #1930,
message `3a7153c1-f16e-43d1-a6eb-04235accb1cd`. Source is the commit containing
this report on `server/platform-sweep-22-r`; exact pushed SHA in the handoff.

## Result and reproduced cause

PS-FUNC-API-083 / W-24 is **fixed-unverified for the server capability gap**.
Reader, Showcase and recipe_state now report whether a Verse can be shared.
Reader and Showcase work reads report whether each work can be shared and its
canonical target. Android can hide unavailable Share actions without guessing
from the parent Verse's visibility. Client integration, independent review,
release and installed proof remain.

The exact owner's refused work has not been correlated; its stored visibility
is UNKNOWN. This is not a claim that a public work failed or that the live
incident is resolved. The baseline fixture runs the actual Reader normalizer
and share callback from the exact base: a public work emits SHARE_POST; a
members/private work produces the exact "Only public works can be shared."
notice. A public parent does not make every work public. Source inspection
shows Reader roots offer Share for non-archived works before this callback,
while the runtime reports unconditional canShare:true and work payloads lack
that capability. Those inconsistent controls are the confirmed gap.

Showcase had the sibling unconditional runtime capability and would issue a
private/member target link with publiclyReadable:false. W24 intentionally
changes that action to refuse unavailable targets before recording setup
completion. It does not promote visibility or relax any read authority.

## Implementation and client contract

`recipeShareCapabilities.js` reuses the existing strict crawler Verse check from
W05, now exported without behavioral changes. That check loads the anonymous
card, requires public/active/non-invite-only state, then performs fresh
containment, moderation and owner-lifecycle checks. Missing configuration or
unknown authority produces false. No optimistic public link or global cache
of a positive capability is added.

Work capabilities additionally use the existing batched anonymous post reader
with accessOnly:true, once for the bounded page. It reads persisted authority
fields without fetching post bodies/media, preserving existing Verse audience,
author privacy, lifecycle, moderation and age rules. Candidates must be public,
unarchived and bound to the same Verse. Author-held/removed/stripped projections
are never shareable. The anonymous result must still be a public, live Verse
post in the same Verse. A dependency failure disables sharing; it does not
replace or hide the caller's already-authorized work or own-held rendering.

The additive fields are `capabilities.canShare` and, on a work,
`share:{type:"verse-post",id:"<canonical post ID>",url:"<public origin>/s/verse-post/<ID>/work"}|null`.
The cosmetic slug is constant so an owner-only title/revision cannot enter it.
The existing destination resolver and media gates recheck current authority;
this capability is a presentation hint, not an access grant.

Surfaces: Reader runtime and works list/detail/saved; Showcase runtime and works
list/detail, including the authorized public wall; recipe_state including Hub.
Unavailable Reader/Showcase runtime share is null. The public Showcase wall
preserves its existing `{wallUrl:null}` shape. All have canShare:false when
public sharing is unavailable. Unrelated identities, permissions and content
remain unchanged. No new endpoint or migration is required.

Pure mutation acknowledgements conservatively return false/null until the
existing work GET/list establishes current public authority. Android must
preserve these fields in adapters and refresh after mutation, render Share only
for an exact true flag, and use the returned canonical target. A missing field
is false; the client must not infer permission from parent visibility, promote
a work's visibility, or display owner-held scanning state. A later access change
still receives the existing generic unavailable behavior at resolution.

The existing Showcase share action now returns HTTP403
`SHOWCASE_SHARE_UNAVAILABLE` for private/held/unavailable targets before setup
writes. Its successful response envelope remains unchanged, with
publiclyReadable:true. Two historical tests that expected private/member links
were updated for this explicit W24 decision; no tests were retired.

Contract: `walkthrough-2026-11-04.10`. Only version and shareCapability changed;
all 53 earlier desired examples and every other section are carried unchanged.
Three new examples cover unknown authority, mutation refresh and missing origin.

## Verification and limits

- I/fixture: exact-baseline normalizer/callback reproduction in
  `evidence/release-2-2-5-share-capability/baseline.mjs` and baseline.txt.
- I/fixture: 176/176 Vitest across seven files, then 40/40 on the two files
  extended with final public-wall and recipe_state coverage: **178 distinct
  passing cases, 41 new**. Actual runtime/list/detail/saved/action projections
  run with isolated I/O. Existing W05 crawler and publication suites cover the
  reused authority boundaries. No database/provider/network proof is claimed.
- Positive and negative controls include public links, private/invite-only
  parents, members/private works, anonymous reread denial, held/removed/archived
  rows, wrong Verse/Main-post identity, unavailable dependencies, preserved own
  content, mutation echoes, and refusal before setup completion.
- C/I: 12/12 package probes and 56 desired examples. These examples describe the
  contract; they do not substitute for implementation tests.
- C: exact base fetched, push dry-run passed, 14/14 input hashes verified. Own
  changed legal bindings refreshed only; activationAllowed remains false and
  all three Vercel deployment guards remain false. The same four legal readiness
  prerequisites remain unresolved, without a source-binding mismatch.

The new optional authority reads add bounded work to page/detail requests.
Production latency, SQL policy parity, the owner's specific incident and
installed client behavior are unverified. Source/fixture evidence is not a
live pass. Prior W22 disposable/catalog evidence and W09's DM-only scope carry;
no new SQL, migration, production read/write, build, install, deploy, environment
change or user email occurred. No check_go-dependent action was taken.

## Release and continuation

Include these server bytes and Android's capability consumption in the reviewed
combined 2.2.5 release. No new variable or migration step. Existing migrations
31–37 and the www hosting correction remain in the combined owner grant. Rollback
uses the previously reviewed release source; there is no W24 schema rollback.
Final cumulative Android bindings are folded at its candidate, not at each
progress commit.

Next server chunk: W26 Aesthetic room creation refusal and tracker verification;
then C-PRIV and P3s; call UI server needs and E2EE groundwork OFF last. W09 native
counts/discovery/markers stay deferred under081 (coordinator alias080b).

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta:0; no actions or reversal.
Skills used: none applicable. Phones, drafts, preserved media and recovery
proofs untouched. No owner-acceptance claim. PS-3.11 remains in_progress.

Full paths:
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-share-capability.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/contracts/walkthrough-225-contract.json
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-share-capability/
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/context.md
