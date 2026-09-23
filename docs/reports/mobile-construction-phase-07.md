# Mobile construction — Phase 7: distribution preparation

September 23, 2026. Executor: Claude Opus 5. Branch:
`track-b/p7-distribution-preparation`. Worktree:
`/home/iamnaym0ri/projects/rora-p7-distribution-preparation`.

**Phase 7 construction and submission preparation are complete within the
coverage below.** The carried push-recovery defect is fixed and proved against a
window larger than the one it failed on. The release path is reproducible from a
single resolved profile and produces a verified, hashed, unsigned App Bundle.
The data, SDK and permission inventory is reconciled against source, both store
disclosure drafts are written from it, and the requirement matrix names what is
satisfied, what is missing and who owns each remaining decision. Three
store-required controls that did not exist are implemented.

This is **not** store approval, legal activation, deployment, signing, or
device verification. iOS has still never been compiled. Nothing ran on a phone.

## Authority, context and provenance

Execution authority was the **original checkout's uncommitted**
`/home/iamnaym0ri/projects/rora/docs/parking3.md`, the September 23 Phase 7
brief. The `parking3.md` committed at the repository root is an older Phase 4
brief — the same trap Phase 6 recorded for `parking.md`, and worth restating:
a committed parking file is not the current instruction.

Read before work: the repository AGENTS.md, Phase 1–6 reports and closure
addenda, `phase7-handoff.md`, `phase6-push-closure.md`,
`phase6-reliability-contract.md`, `phase6-surface-matrix.md`,
`phase5-push-contract.md`, `phase5-push-configuration.md`, the Phase 4
transport and capability records, and the single deferred register. Then the
actual code: the push architecture end to end, the native projects, the
dependency and native-library graph, the browser and device storage, the
account deletion and age paths, the reporting and blocking paths, and the legal
artifact machinery.

| Anchor | Verified full SHA |
| --- | --- |
| Complete Phase 6 tip (base) | `242b412d3986ea47620728a8f251367d673abc7f` |
| Phase 6 final implementation | `314f5d87748a841a7ec92ad25c5f1c24e29c4a2e` |
| Phase 6 opening closure | `e60a2972b619a331d73b81857d1828f87325b939` |
| Complete Phase 5 base | `2ac5e6267aa16ddc619fbdc7e5ae81ed191e1cfe` |
| Main / Track A inspected | `405e57789b63910f9aa2a7d01c3b1775dcb2947d` |
| Pre-parallel comparison anchor | `f83748693d7decb0c9b7fdd2a02265e07e8b241f` |
| Phase 7 opening fix | `8f8493aa` |
| Phase 7 release preparation and store controls | `b0ba1d13` |

Every anchor in the brief's provenance table was checked against the actual
graph, including that `242b412d` descends from `314f5d87`. Phase 6's correction
stands: **no later legal-binding commit exists after the Phase 5 report tip**,
and none was invented here.

Report, contracts and evidence are in a subsequent documentation-only commit,
whose SHA cannot be embedded in its own content; the closing message identifies
the final complete branch SHA.
[Provenance](mobile-construction-phase-07-evidence/provenance.json),
[changed paths](mobile-construction-phase-07-evidence/changed-paths.txt),
[verification](mobile-construction-phase-07-evidence/verification.json),
[artifacts](mobile-construction-phase-07-evidence/android-artifacts.json) and
[overlaps](mobile-construction-phase-07-evidence/integration-overlaps.txt).

**Parent packets.** `docs/p1.md` is still the Phase 5 brief and `p2.md` still an
A3b Audience brief. They are not recovered September 20/21 packets. Retained
earlier analysis; historical-only reconciliation stays with the strategy owner.
No blind search was repeated.

Original checkout dirtiness was preserved: three parking files, the light-theme
report and CSS, the appearance media mocks and the untracked B1 recon report.
Dependencies were installed only in this isolated worktree. The `rora-b2-trial`
API container still mounts Phase 2 source and no service was rebound — every
database proof here imports this worktree's own handlers and models and talks to
the isolated PostgreSQL, gateway and REST directly, with a fake provider.

## Package A — the carried push-recovery defect, fixed

Detailed contract: [phase7-recovery-contract](../mobile/phase7-recovery-contract.md).

Phase 6 recorded the inbox-to-outbox repair sweep's 200-row scan as an inherited
*capacity* limit for the push owner to assess under load. **It was not a
capacity limit. It was a defect, and the arithmetic is not subtle.**

`reconcileMissedEvents` read the oldest 200 notifications in a fifteen-minute
window and only then removed the ones that already had a delivery row. In
ordinary operation the inline enqueue succeeds, so nearly every row in that
window is already queued: the limit was spent on finished work, the filter
removed all of it, and the sweep returned nothing — while a genuine hole sat
behind that prefix and was never reached. Raising 200 to 2,000 moves the cliff
to the 2,001st row, because the budget is still spent before the filter runs.

**Proved as data rather than argued.** `pushFairRecovery.pgproof.mjs` writes 260
notifications into the window with 240 already delivered and 20 real holes. The
old read's shape, run as SQL over exactly those rows, returns **0**. The new one
returns the 20 and *scans only those 20* — covered work never enters the budget.

The fix filters in SQL, so the limit applies to work that needs doing.
`push_find_recoverable_events_v1` is an anti-join per (event, installation):
an event is candidate work only while some installation that should already have
been told still has no delivery row. Four rules live in the read rather than
after it, because each is a way for impossible work to hold the front of the
window forever:

| Rule | What it stops |
| --- | --- |
| Any delivery row excludes that pair | A suppressed, failed or expired row is still a row. Terminal work is never resurrected and never re-consumes the budget |
| The type must be one the policy pushes | A refusal or a retired type can never get a delivery row |
| The recipient's account-level push must be on | Same; otherwise one switched-off account starves everyone behind it |
| `attached_at <= created_at` | Reading coverage per installation is what makes a partial fan-out recoverable — and also what would hand a phone that attached five minutes ago everything written before it existed. That is backfill, not recovery |

The attachment cut-off is applied twice on purpose, in the read and again in
`enqueueForInboxEvent`, so the two agree rather than one trusting the other.
`accountPushEnabled` in JavaScript remains the authority on preference; the SQL
predicate exists to keep ineligible recipients out of the budget, and a contract
test fails if they drift.

A pass walks the window by keyset cursor on `(created_at, id)` — the id is the
tiebreak, because a fan-out writes many notifications in the same microsecond
and a timestamp-only cursor either repeats a tie or steps over it. The cursor is
kept **only** when the budget stopped a pass mid-window and dropped the moment
the window finishes, so a notification committing behind the cursor is never
permanently skipped; a worker restart loses it, which is the same safe state as
a finished window.

Operational output now separates **recovered**, still **pending**, **expired**,
and **exhausted** — the last logged at `warn`, because sustained exhaustion is
the only signal here an operator can act on. A missing migration reports
`unavailable` at warn instead of behaving like an empty window; recovery quietly
doing nothing is the failure this whole package is about.

The preflight contract moved to `phase7-recovery-v1`. `phase6-actions-v1` still
means what it meant, so a deployment pinned to it is unaffected; asking for the
new one against a Phase 6 database returns `schema_contract` and blocks the
rollout. Both directions are proved on disposable PostgreSQL.

**No throughput promise is made.** Recovery is bounded on purpose: fifteen-minute
lookback, sixty-second settle margin, 200-candidate pages, 1,000 candidates per
pass. A hole older than the lookback is gone.

## Packages B–E — release preparation

**B, the release source and deployment contract.**
[phase7-release-manifest](../mobile/phase7-release-manifest.md) ties source
SHAs, lock hashes, the three migration hashes, the configuration profile, the
worker schedule, the rollback boundary and the artifact hashes together.

The identity of an artifact was hard-coded in four places that could disagree,
and `VITE_MOBILE_APP_VERSION`/`_BUILD` — read by the installed-client header
since Phase 4 — were never defined, so **every build so far reported itself as
`undefined`**. Compatibility and update-required decisions are made from that
value; a build that cannot say which build it is cannot be told it is too old.
One profile module now resolves app id, name, version, build, link host and
origins and hands the same values to Vite, Gradle and Capacitor. The trial keeps
its provisional defaults and its refusal to point at production. The release
channel has **no defaults**, because an app id or a build number is a decision
someone signs their name to, and a default would be the script inventing it.

Signing fails honestly: all four keystore inputs or none, half-configured is an
error, `RORA_REQUIRE_SIGNING=1` turns an unsigned artifact into a build failure,
and **there is no fall back to the debug key** — a debug-signed `app-release.aab`
is indistinguishable from a real one in a file listing and the mistake is found
by the store.

`verifyArtifact.mjs` opens the APK or AAB and reads it, rather than trusting the
log of the tool that produced it: every native library's ELF `PT_LOAD` alignment
and its offset in the archive, the packaged web assets hashed against the built
bundle, the private-data-plane patterns, and the real signing state. It uses a
small ZIP and ELF reader written for the purpose, because `unzip` is not
installed on this host and the one thing worse than sixty lines of ZIP parsing
is verifying a release artifact by trusting a build log.

**C, the data, SDK and privacy inventory.**
[phase7-data-and-disclosures](../mobile/phase7-data-and-disclosures.md)
reconciles source, database, native dependencies and browser storage, and
carries an evidence-linked draft for **both** forms, written separately because
Apple and Google define their terms differently. Three things the Phase 6
inventory did not say:

1. **Google Fonts.** Ten stylesheet loads from `fonts.googleapis.com` on every
   cold launch of the native app. A third-party disclosure, a startup network
   dependency, and a known GDPR sore point.
2. **A Pinterest CDN default avatar**, hotlinked per render from
   `profileDefaults.js`, and not rights-cleared for the use.
3. **Verse impression events are transmitted**, not merely buffered locally —
   which is why Product Interaction appears in both drafts.

There is no analytics, crash-reporting, advertising or attribution SDK, and none
was added to make a form easier to answer. Exactly one native library ships —
`libdatastore_shared_counter.so`, via firebase-messaging → androidx.datastore —
and **Google's 16 KB page-size requirement is satisfied and proved**: every
`PT_LOAD` segment is `0x4000` in all four ABIs and each is stored page-aligned
in the archive. That check now runs on every release build.

The iOS privacy manifest was a single required-reason entry and is now complete:
`NSPrivacyTracking false`, an empty `NSPrivacyTrackingDomains`, eight collected
data types with purposes, and `FileTimestamp`/`C617.1`. UserDefaults, DiskSpace,
SystemBootTime and ActiveKeyboards are **deliberately not declared** — a search
of every shipped plugin's Swift source found no use of any of them, and Apple's
own instruction is not to insert an approved reason that actual use does not
support. `UIRequiredDeviceCapabilities` no longer claims `armv7` on an
arm64-only target, and `ITSAppUsesNonExemptEncryption` is set to `false` on
stated evidence, flagged as the account holder's confirmation.

**D, store-facing controls.**
[phase7-store-readiness](../mobile/phase7-store-readiness.md) is the
requirement-by-requirement matrix, each row with its source URL checked on
September 23, 2026. Three controls both stores require did not exist and now do:

- **Reporting a post or a comment.** At the Phase 6 tip the subject types with
  a live caller were `user_profile`, `main_dm_message`, `verse_dm_message` and
  `verse_chat_message` — individual messages were already reportable. **`post`
  and `comment` were not.** The endpoint has accepted both since it was written
  and the catalog had copy for both, but nothing in Rora Main ever called them,
  so the answer to "this specific post is abusive" was "go and report the
  person". Main posts, comments and replies are now reportable through the
  existing modal, with the ids the moderation normalizer actually resolves. A
  reply written by someone else previously had no action row at all, so there
  was nowhere to report it from.

  *A note on how this was found, because it nearly went in wrong.* A first pass
  grepped for `openReport(` and concluded that only a profile and a DM
  counterpart could report anything. That missed every call site that passes
  the handler down as a prop — `onReport={openReport}` — which is how message
  reporting is wired. The corrected claim above is what the subject types
  themselves show.
- **`/delete-account`**, the public web resource Play requires. Functional
  signed out, names Rora and the operator, states what deletion removes and what
  survives, and gives a request route for someone who cannot sign in — because
  the policy is explicit that the resource must not send them back to reinstall
  the app.
- **`/child-safety`**, the published CSAE standards a Social-category app cannot
  publish without. Prohibits the conduct explicitly, names the in-app report
  route, states the removal and NCMEC-reporting position, and links cybertip.org.

Both pages are exempt from the account gates, because the people most likely to
need them are exactly the ones a gate would stop: someone mid-deletion, or
someone who has not accepted a policy update.

Also fixed: `reportSchema` now declares `subaccount_id`. The controller has
always read it into `reporterSubaccountId` and `validate()` replaces `req.body`
with the parsed result, so Zod silently stripped it and
`content_reports.reporter_subaccount_id` was always null.

**Listing and reviewer material.**
[phase7-listing-and-review](../mobile/phase7-listing-and-review.md) carries the
name, subtitle, short and full descriptions for both stores with character
counts, keywords, category rationale, release notes, the five URL fields mapped
to real routes, reviewer notes, a screenshot plan tied to journeys verified in
source, a reviewer-access plan, and the beta prerequisites. It records what it
deliberately does **not** claim and why — no offline mode, no performance claim,
no security adjective beyond the implemented controls, and nothing about how a
Verse is made, because describe-first creation sends the description to a
third-party model provider that the in-effect Privacy Policy does not disclose.
That is D-4 reaching the listing copy, and it is why the copy avoids the
subject rather than working around it.

**Three corrections to widely-repeated "requirements"**, each verified against
the published text: Apple's Guideline 4.8 is now *Login Services* and never names
Sign in with Apple — but its exception is "**exclusively** your own systems", so
Google and Discord being live means the equivalent-login requirement fires
regardless. Guideline 1.2 contains **no 24-hour SLA**; that lives in App Review's
rejection template along with a EULA no-tolerance clause the guideline omits.
And Play does **not** mandate partial deletion — it frames it as an opportunity.

**E, native release preparation.** Android already met target API 36. The app
theme did not: `AppTheme` referenced three colours this project never defined, so
they resolved from `@capacitor/android`'s own stock Material Indigo and Pink.
Every build so far has been themed as a template app — not a visual choice
anyone made, just a resource nobody defined. Defining them with the product's
existing values is finishing the launch appearance, not a rebrand.

`associations.mjs` now takes a **list** of Android fingerprints. It took exactly
one, which was right when the only signature was a local trial key and is wrong
now: Play App Signing enrols new apps in quantum-ready hybrid signing, producing
three keys, all of which must appear in `assetlinks.json`. Registering one does
not fail loudly — link verification simply stops matching on whichever devices
got the other signature, and it looks like a routing bug for weeks.

One regression was introduced and caught here: splitting the trial and release
channels initially set `VITE_MOBILE_TRIAL=0` for a release, and that flag gates
`isNativeTrial()`, which twenty-odd call sites use to mean "this is the bundled
app" — native share, attachment export, the OAuth browser, the back stack, the
installed-client header. A release build would have behaved like the website.
The flag is now split in two.

## Verification

[Full record](mobile-construction-phase-07-evidence/verification.json).

| Check actually run | Result |
| --- | --- |
| Backend push unit and contract suite | 85/85 (was 75) |
| Fair recovery — disposable PG + isolated stack | 11/11 |
| Phase 5 delivery stack | 9/9 |
| Push delivery schema | 13/13 |
| Phase 6 reliability, DM stack, current eligibility | 9/9 |
| Account-deletion catalog manifest | 6/6; 102 entries / 108 columns, unchanged |
| Auth OAuth contract | 88/88 |
| Inbox event vocabulary | 31/31 |
| Legal artifact guard, backend syntax | pass |
| Frontend mobile and release-profile checks | 67/67 (was 58) |
| Frontend account state and store controls | 41/41 (was 33) |
| Ordinary web build, legal + private-plane guards | pass; 66 assets, 0 forbidden findings |
| Native release path, AAB + APK | pass; 0 issues; hashes in the manifest |
| Artifact inspection | 87 assets hash-matched; 4 libraries 16 KB-aligned both ways; 0 forbidden findings; unsigned |
| Release profile refusals | pass; five deliberate misconfigurations each refused by name |
| New public pages, real browser, signed out | pass |
| Changed frontend lint | zero new errors or warnings |
| Legal release readiness | exactly the four known activation issues, no `source_mismatch` |
| Live catalog after applying the Phase 7 migration | pass; ownership, grants, index validity and all three contract answers checked |
| iOS compilation, real providers, physical devices | **not run** — toolchain, credentials and hardware unavailable. Phase 8 |

**Resolved during the run, recorded rather than hidden.** The first release build
failed inside the legal artifact guard because `backend-logic/package.json` is a
bound source — and the mobile config's `closeBundle` hook then reported a missing
`index.html`, hiding the real cause. `build.mjs` overwrote an inherited
placeholder opt-in. The disposable-PostgreSQL cursor test looped on one row
because `pg` parses `timestamptz` into a JS `Date`, which holds milliseconds
while Postgres stores microseconds; production reads the value as a string from
PostgREST and is unaffected. A fixture collided on the live-token unique index
because three installation ids shared a 20-character prefix.

**Inherited failures, not fixed.** `accountLifecycle.contract.mjs` still expects
the older `!eligibility.canDelete && !force` expression and fails against the
unchanged implementation. `FeedSection.jsx` retains four pre-existing unused
share variables, identical to the Phase 6 tip. Three moderate frontend advisories
remain from the base; no forced dependency change. No claim is made that every
repository-wide test or lint run is green.

## Fixed, partial, deferred and audit mismatch

- **Fixed in source and locally verified:** the push-recovery defect, with the
  old read's failure reproduced on the same rows; the versioned preflight
  contract; `test:mobile-reliability`'s missing environment; the release profile
  and the version binding that shipped `undefined`; honest signing; artifact
  verification including 16 KB; the Android theme's stock Capacitor colours;
  multi-fingerprint associations; the iOS privacy manifest and plist keys;
  reporting Main posts, comments and replies; `reportSchema`'s stripped
  `subaccount_id`; the two public pages and their gate exemptions.
- **Partial evidence:** the release path was exercised on the provisional trial
  identity, not on approved identifiers. The new pages were rendered in a
  browser, not on a device. Android compiled; **iOS has never been compiled**.
- **Deferred software and integration:** shared review of the `inbox_events`
  index and the deletion manifest; the Apple token migration and provider
  registration; Track A reconciliation; the Track A request-shipped and
  owner-alert producers; OAuth-only deactivation; the inherited lint and test
  issues. Content filtering (D-2) and the manual step in deletion completion
  (D-1) are product decisions with options in the readiness matrix.
- **Deferred external evidence:** Mac, Xcode, signing, provider accounts,
  devices, beta distribution and submission. Phase 8 is test–fix–retest.
- **Audit mismatches corrected:** Phase 6's framing of the repair sweep as a
  capacity question rather than a defect; the claim that the installed-client
  header carried a version; "Sign in with Apple" as the name of Guideline 4.8;
  the 24-hour UGC SLA as published guideline text; and a mandatory partial
  deletion in Play's policy.
- **Audit mismatch found late, and not fixed here: the Main composer is not
  mounted.** `src/main/composer/` has zero inbound references anywhere in
  `src/`; `MainComposerOverlay` is the only consumer of `useComposerState` and
  `useContentCreate`, and nothing renders it. It is tree-shaken out of the
  shipped bundle — `draft:main-composer:1` does not appear in `dist-mobile`.
  Phase 6 listed the Main composer as a connected durable-draft surface and
  reported a "Real Main composer" browser proof; that proof exercised the
  component, not the app. Mounting it or removing the dead control is a product
  decision (D-8), not a Phase 7 repair, and the listing copy was written to
  avoid claiming Main posting because of it.
- **Inventory correction found while drafting the listing: Giphy.** The GIF
  search is proxied server-side, which made it easy to assume the feature was —
  but the picker renders thumbnails straight from `media*.giphy.com` and
  choosing a GIF fetches its bytes from Giphy in the browser. It was missing
  from the first draft of the inventory and is now in it and in D-9. Two unused
  iOS photo-library purpose strings (D-11) and the iPad device family (D-10)
  came out of the same pass.

## Shared-zone touches

Phase 7 changed **39 paths**. Measured at the pre-parallel anchor `f8374869`,
Track B has changed 582 and Track A 132, with **22 overlapping** — unchanged
from Phase 6. Exactly **two** of Phase 7's paths are in that set:

| Path | Change | Reconciliation |
| --- | --- | --- |
| `rora-frontend/src/main.jsx` | Two public routes and their imports | Purely additive; take both sides' routes |
| `shared/legal/release.json` | Source bindings only | Recompute after combining source; do not copy either branch's hashes |

The one Phase 7 change to a shared Track A **table** is the additive
`inbox_events (created_at, id)` index, created concurrently outside its
transaction. It needs the schema owner's review and has not had it.

Auth and session, the notification interface, routing, shared schema, media
identity and legal source bindings were recorded in the parent
`docs/coordination/LOG.md` and `DATA_INVENTORY.md`. Those files are outside this
Git worktree and have been updated there, not silently counted in a repo commit.
**Their Phase 6 and Phase 7 changes remain pending review; passing tests imply
no review.**

## Owner actions

1. **Account holder, and two of these are urgent.** Answer Apple's age-rating
   **social-media questions**, required for submissions from this month, and
   override to 16+ to match the EULA. Name a **child safety point of contact** in
   Play Console and establish the NCMEC reporting process — Play blocks
   publishing without it. Then: developer account type, final app id, display
   name, version, launch regions, signing keys, provider credentials, and the
   encryption export confirmation.
2. **Product owner.** Decide D-2 (content filtering) — both stores require a
   filtering method and Rora has none; the `feed.showSensitive` toggle controls
   a signal nothing sets. The age-rating answer depends on it. Then D-1: the
   published deletion timeline must be one the manual review step can meet.
3. **Legal owner.** D-4 — the in-effect Privacy Policy still omits the AI
   processing, and `activationAllowed` is `false` with ten prerequisites unmet.
   Phase 7 changed no policy text, no selection and no activation flag.
4. **Schema and shared-file owners.** Review the `inbox_events` index, the three
   migrations' order, the deletion manifest entries and the 22 overlapping
   paths. Nothing here has been reviewed.
5. **Release and operations owner.** Apply the three migrations before any code
   deployment or auto-deploying merge; pass `preflight:mobile` at
   `phase7-recovery-v1`; schedule the dispatcher and the daily receipt cleanup;
   keep the verifier keys across the thirty-day receipt window. Watch
   `exhausted` in the dispatcher's output.
6. **Track A and account-lifecycle owners.** Still yours: the request-shipped and
   owner-alert producers, and OAuth-only deactivation.
7. **Phase 8 executor.** Use [phase8-handoff](../mobile/phase8-handoff.md) and
   the single [deferred register](../mobile/deferred-evidence.md). Note that
   Play's closed test — 12 testers, 14 continuous days — sets the earliest
   possible submission date, and it has not started.
