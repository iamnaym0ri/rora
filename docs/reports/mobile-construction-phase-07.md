# Mobile construction — Phase 7: distribution preparation

September 23, 2026. Executor: Claude Opus 5. Branch
`track-b/p7-distribution-preparation`, worktree
`/home/iamnaym0ri/projects/rora-p7-distribution-preparation`.

> **A final closure pass followed this report and is the current state of the
> branch:** [Phase 7 final closure](mobile-construction-phase-07-closure.md). It
> mounts the Main composer (D-8), connects the author's content warning to the
> reader (D-2), replaces the stock Capacitor branding on both platforms, bundles
> the fonts, retires the Pinterest avatar — and fixes an account-deletion defect
> this report did not find, which stopped **every** purge for **every** account.
> Several statements below are corrected in place; each correction says so.

**This is the whole of Phase 7 in one document.** It was seven files; they are
now seven parts, because nobody reading a release decision wants to open seven
tabs to find out whether the thing is ready. The content is unchanged — only
the headings moved down a level and cross-references became anchors.

One document is deliberately **not** folded in:
[the deferred setup and evidence register](../mobile/deferred-evidence.md).
It spans every phase — Phase 6 wrote into it, Phase 8 will too — and the
construction brief was explicit that there is one register and no competing
copies. Folding a shared, living register into one phase's report would make
exactly the competing copy it warns about.

The Phase 6 handoff that commissioned this work,
[phase7-handoff.md](../mobile/phase7-handoff.md), also stays where it is: it is
Phase 6's output, not Phase 7's.

### Contents

1. [Part I — Implementation report](#part-i--implementation-report)
2. [Part II — Push recovery: coverage and limits](#part-ii--push-recovery-coverage-and-limits)
3. [Part III — Release manifest and deployment contract](#part-iii--release-manifest-and-deployment-contract)
4. [Part IV — Data, SDKs and store disclosures](#part-iv--data-sdks-and-store-disclosures)
5. [Part V — Store readiness: requirements, evidence and owner decisions](#part-v--store-readiness-requirements-evidence-and-owner-decisions)
6. [Part VI — Store listing and reviewer access](#part-vi--store-listing-and-reviewer-access)
7. [Part VII — Phase 8 handoff: external validation, signing and submission](#part-vii--phase-8-handoff-external-validation-signing-and-submission)

---

## Part I — Implementation report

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

### Authority, context and provenance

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

### Package A — the carried push-recovery defect, fixed

Detailed contract: [Part II](#part-ii--push-recovery-coverage-and-limits).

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

### Packages B–E — release preparation

**B, the release source and deployment contract.**
[Part III](#part-iii--release-manifest-and-deployment-contract) ties source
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
[Part IV](#part-iv--data-sdks-and-store-disclosures)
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
[Part V](#part-v--store-readiness-requirements-evidence-and-owner-decisions) is the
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
[Part VI](#part-vi--store-listing-and-reviewer-access) carries the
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

### Verification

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

### Fixed, partial, deferred and audit mismatch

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

### Shared-zone touches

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

### Owner actions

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
7. **Phase 8 executor.** Use [Part VII](#part-vii--phase-8-handoff-external-validation-signing-and-submission) and
   the single [deferred register](../mobile/deferred-evidence.md). Note that
   Play's closed test — 12 testers, 14 continuous days — sets the earliest
   possible submission date, and it has not started.

---

## Part II — Push recovery: coverage and limits

This supersedes the capacity note in
[phase6-push-closure](../mobile/phase6-push-closure.md), which recorded the sweep's
200-row scan as an inherited limit for the push owner to assess. It was not a
capacity limit. It was a defect, and it is fixed.

### The defect

`inboxModel.createInboxEvent()` commits a notification and then enqueues its
push. Two writes, not one: a process that dies between them leaves a durable
notification that no phone was told about. `reconcileMissedEvents` exists to
close that window.

It read the oldest 200 notifications in a fifteen-minute window, and only then
removed the ones that already had a delivery row:

```
select ... from inbox_events
 where created_at >= since and created_at < until
 order by created_at limit 200;          -- the budget is spent HERE
...then drop everything already queued.  -- the filter runs after
```

In ordinary operation the inline enqueue succeeds, so nearly every row in the
window already has a delivery. The limit was therefore spent on finished work,
the filter removed all of it, and the sweep returned nothing — while a real
hole sat behind that prefix and was never reached.

This is not a size problem. Raising 200 to 2,000 moves the cliff to the 2,001st
row. The budget was being spent before the filter ran, and that is what
changed.

`tests/pushFairRecovery.pgproof.mjs` reproduces it as data: 260 notifications
in the window, 240 already delivered, 20 genuine holes. The old read's shape,
run as SQL against those exact rows, returns **0**. The new read returns the
20, and scans only those 20.

### What the sweep does now

The candidate read is a SQL anti-join,
`push_find_recoverable_events_v1`, so the limit applies to work that actually
needs doing. An event is candidate work only while **some installation that
should already have been told still has no row in the outbox**.

Four rules are in the SQL, not after it, because each one is a way for finished
or impossible work to consume the budget forever:

| Rule | Why it is in the read |
| --- | --- |
| A delivery row of any state excludes that pair | A suppressed, failed, expired or accepted row is still a row. Terminal work is never resurrected and never re-consumes the budget. |
| `event_type` must be in the policy's pushable set | A type the policy refuses can never get a delivery row. Left in, it returns every pass, at the front of the window, ahead of real work. |
| The recipient's account-level push must be on | Same reason. An account with push off keeps producing notifications that can never be queued. |
| `installations.attached_at <= events.created_at` | Coverage is read per installation, which is what makes a partial fan-out recoverable. It is also what would hand a phone that attached five minutes ago everything written before it existed. That is backfill, not recovery. |

The attachment cut-off is applied twice on purpose — once in the read, and
again in `enqueueForInboxEvent` before the write — so the two agree rather than
one trusting the other. `accountPushEnabled` in JavaScript remains the
authority on preference; the SQL predicate exists to keep ineligible
recipients out of the budget, and `pushRecoveryContract.test.mjs` fails if the
two drift apart.

### Bounds, and how a pass resumes

| Bound | Value | Meaning |
| --- | --- | --- |
| Lookback | 15 minutes | A hole older than this is gone. Deliberate. |
| Settle margin | 60 seconds | The sweep never races the inline enqueue for a notification written moments ago. |
| Page size | 200 candidates | One read. |
| Pass budget | 1,000 candidates | The most database work one pass will do. |
| Delivery TTL | 4h for DMs, 12h Verse engagement, 24h otherwise | Unchanged. Nothing here extends how long a push is worth sending. |

A pass walks the window forward by keyset cursor on `(created_at, id)` — the
id is the tiebreak, because a fan-out writes many notifications in the same
microsecond and a timestamp-only cursor either repeats a tie or steps over it.

The cursor is kept **only** when the budget stopped a pass mid-window, and
dropped the moment the window is finished. A one-way scan would step over a
notification that commits with a timestamp behind the cursor — a long
transaction, a clock that moved — and never revisit it. So every unbudgeted
pass starts at the beginning of the window again, which now costs nothing
because covered work is filtered in SQL. The cursor is process-local: a worker
restart loses it, which is the same safe state as a finished window.

### What the operator sees

`reconcileMissedEvents` returns, and the dispatcher logs:

| Field | Meaning |
| --- | --- |
| `scanned` | Candidates examined. In a healthy system this is near zero, because the inline path is working. |
| `recovered` / `queued` | Notifications that got at least one new delivery row, and the number of rows written. |
| `pending` | Examined, nothing written, still eligible — a race with the inline path, self-healing next pass. |
| `expired` | Past its own TTL. A loss, not a backlog. Unreachable while the shortest TTL (4h) exceeds the lookback (15m); the counter is there so a TTL change cannot make it silent. |
| `exhausted` | **The signal that matters.** The pass ran out of budget before the end of its window. One is noise; sustained exhaustion means holes are being made faster than they are closed. Logged at `warn`. |
| `unavailable` | The read is missing — the Phase 7 migration has not been applied. Logged at `warn` rather than behaving like an empty window, because recovery silently doing nothing is the failure this whole contract is about. |

### What this still does not promise

- **Not exactly-once.** A notification is enqueued inline, or within one sweep,
  or never — and "never" only if it was already ineligible or the hole is older
  than the lookback.
- **Not a throughput guarantee.** Recovery is bounded on purpose. No burst
  capacity is claimed, and `exhausted` exists precisely so the bound is visible
  rather than assumed.
- **Not delivery.** `accepted` means APNs or FCM took the message. It does not
  mean a phone displayed it, a person read it, or that it can be recalled.
- **Not new reach.** Recovery may only queue what the inline path would have
  queued at the moment the notification was written. Audience, preference,
  block, moderation, account, binding and expiry checks are unchanged, and
  every one of them runs again at send time.

### Release prerequisite

The dispatcher calls a function that does not exist on a Phase 6 database, so
the preflight contract moved with it:

```
npm run preflight:mobile      # now asserts required_contract phase7-recovery-v1
```

`phase6-actions-v1` still means exactly what it meant, so a deployment pinned
to it is unaffected. Asking for `phase7-recovery-v1` against a database
carrying only the Phase 6 migration returns `schema_contract` and blocks the
rollout. `tests/phase7ReleaseSchema.pgproof.mjs` proves both directions on a
disposable PostgreSQL.

Apply order, before any code deployment or auto-deploying merge:

1. `TRACK_B_2026-09-23_push_delivery.sql`
2. `TRACK_B_2026-09-23_dm_notification_recovery.sql`
3. `TRACK_B_2026-09-23_push_fair_recovery.sql`

The third file ends with a `CREATE INDEX CONCURRENTLY` **after** its `commit`.
`inbox_events` is a shared, high-traffic Track A table whose eight existing
indexes all lead with `user_id`; the sweep is the first reader that asks about
the table as a whole, and without that index every pass is a sequential scan of
the whole notification history. Concurrently, because an ordinary
`CREATE INDEX` would block notification writes for the duration. Run the file
with a client that does not wrap it in one transaction (`psql`, not
`psql --single-transaction`). A failed concurrent build leaves an INVALID
index: drop it and re-run that statement.

Phase 7 applied all three to disposable PostgreSQL and to the isolated
`rora-b2-trial` stack only. **Production application and shared-owner review of
the `inbox_events` index remain open**, as they were for Phases 5 and 6.

---

## Part III — Release manifest and deployment contract

This ties a source revision to the migrations it needs, the configuration it was
built with, and the artifacts that came out — so that "which build is that" has
one answer. **Nothing here was deployed, merged, published or applied to a
production database.**

### 1. Source

| Anchor | SHA |
| --- | --- |
| Complete Phase 6 tip (base) | `242b412d3986ea47620728a8f251367d673abc7f` |
| Phase 7 opening fix — fair push recovery | `8f8493aa` |
| Phase 7 release preparation and store controls | `b0ba1d13` |
| Final Phase 7 tip | resolved in the closing message, after the documentation commit |
| Main / Track A inspected | `405e57789b63910f9aa2a7d01c3b1775dcb2947d` |
| Pre-parallel comparison anchor | `f83748693d7decb0c9b7fdd2a02265e07e8b241f` |

Dependency locks, pinned by content:

| Lock | sha256 (first 16) |
| --- | --- |
| `rora-frontend/package-lock.json` | `3576d77ea9b05948` |
| `backend-logic/package-lock.json` | `9e8bda3121120e79` |

Neither lock was changed by this phase. No dependency was added, upgraded or
forced.

### 2. Migrations — apply in this order, before the code

All three are Track B migrations, applied by this phase **only** to disposable
PostgreSQL and the isolated `rora-b2-trial` stack. Production application and
shared-owner review remain open, as they were for Phases 5 and 6.

| # | File | sha256 (first 16) | Adds |
| --- | --- | --- | --- |
| 1 | `TRACK_B_2026-09-23_push_delivery.sql` | `0184eb7b4ab0d328` | `push_installations`, `push_deliveries`, the worker's state-transition functions |
| 2 | `TRACK_B_2026-09-23_dm_notification_recovery.sql` | `fbbc39495b34478e` | DM notification jobs, action receipts, the operation triggers, the catalog preflight |
| 3 | `TRACK_B_2026-09-23_push_fair_recovery.sql` | `53146c8fc2967401` | `push_find_recoverable_events_v1`, the `phase7-recovery-v1` contract, and a concurrent index on `inbox_events` |

**Two things about file 3 that will bite if they are missed.**

It ends with a `CREATE INDEX CONCURRENTLY` **after** its `commit`. `inbox_events`
is a shared, high-traffic Track A table whose eight existing indexes all lead
with `user_id`; the recovery sweep is the first reader that asks about the
table as a whole, and without the index every pass is a sequential scan of the
whole notification history. Concurrently, because an ordinary `CREATE INDEX`
would block notification writes for its duration. **Run the file with a client
that does not wrap it in one transaction** — `psql`, not
`psql --single-transaction`. A failed concurrent build leaves an INVALID index:
drop it and re-run that statement.

The index is the one change in this phase that touches a shared Track A table.
It is additive and takes no exclusive lock in its concurrent form, but it is
still the schema owner's call.

### 3. Preflight

```sh
npm --prefix backend-logic run preflight:mobile
```

Catalog-only: it reads `pg_catalog` and never claims, purges or sends. It is
**mandatory before the production server listens, even with push disabled** —
a missing deletion-manifest table is fatal to a safe rollout, which is a
different state from an optional provider being switched off.

The required contract moved to **`phase7-recovery-v1`**, because the dispatcher
now calls a function a Phase 6 database does not have. `phase6-actions-v1` still
means exactly what it meant, so a deployment pinned to it is unaffected; asking
for `phase7-recovery-v1` against a Phase 6 database returns `schema_contract`
and blocks the rollout. Both directions are proved on disposable PostgreSQL by
`tests/phase7ReleaseSchema.pgproof.mjs`.

Make sure the API schema cache has observed the reviewed migration before
running the check.

### 4. Workers

Rora has no in-repo scheduler; every recurring job is a standalone script run
by an external cron. Scheduling these is a release configuration step, not
something to assume exists.

| Job | Command | Cadence | Notes |
| --- | --- | --- | --- |
| Push + DM dispatcher | `npm --prefix backend-logic run push:dispatch` (`--watch` for resident) | Resident, or every minute | Recovers atomic DM jobs even while provider sending is off. Six attempts, 60s leases, four-hour cutoff, 24-hour cleanup. Multiple instances are safe — the claim is `FOR UPDATE SKIP LOCKED`. |
| Action receipt cleanup | `npm --prefix backend-logic run cleanup:mobile-actions` | Daily | Deletes receipts older than thirty days. **Keep the protected-data verifier keys available across that window**, or a retry cannot recognise its own earlier request. |
| Push retention | `npm --prefix backend-logic run cleanup:pushRetention` | Daily | Existing. |
| Media and account lifecycle | Existing jobs, unchanged | — | The account-deletion sweep is in-process on a 60s tick, lease-fenced. |

**The recovery signal to watch.** The dispatcher now logs `exhausted` at warn
when a sweep ran out of budget before the end of its window. One is noise;
sustained exhaustion means holes are being made faster than they are closed,
and it is the only number here an operator can act on. `unavailable` means the
Phase 7 migration has not been applied and recovery is not running at all —
which is said out loud rather than behaving like an empty window. The full
contract is in [Part II](#part-ii--push-recovery-coverage-and-limits).

### 5. Build configuration

One profile module resolves the identity and hands the same values to Vite,
Gradle and Capacitor: `rora-frontend/scripts/mobile/releaseProfile.mjs`.

| Variable | Trial default | Release |
| --- | --- | --- |
| `RORA_RELEASE_CHANNEL` | `trial` | `release` |
| `RORA_APP_ID` | `com.rorasocial.trial` | **required**, and refused if it still ends `.trial` |
| `RORA_APP_NAME` | `Rora Trial` | **required** |
| `RORA_APP_VERSION` | `1.0` | **required**, `1.2` or `1.2.3` |
| `RORA_APP_BUILD` | `1` | **required**, a positive integer above the last submitted |
| `RORA_LINK_HOST` | `mobile-trial.invalid` | **required**, a real host that serves the association files |
| `VITE_BACKEND_URL`, `VITE_MOBILE_SITE_ORIGIN` | `.invalid` placeholders | **required** HTTPS origins; placeholders and loopback refused |
| `RORA_ANDROID_KEYSTORE` + `_PASSWORD`, `RORA_ANDROID_KEY_ALIAS`, `RORA_ANDROID_KEY_PASSWORD` | absent | all four or none; half-configured is an error |
| `RORA_REQUIRE_SIGNING` | unset | `1` makes an unsigned artifact a build failure |

The trial channel keeps Phase 6's refusal to point at production. The release
channel has **no defaults**, because an app id or a build number is a decision
someone signs their name to.

```sh
export JAVA_HOME=<Temurin JDK 21>   ANDROID_HOME=<SDK with API 36, build-tools 36.0.0>
npm --prefix rora-frontend run mobile:release:plan     # resolve and stop
npm --prefix rora-frontend run mobile:release          # build, sync, bundle, verify
node rora-frontend/scripts/mobile/verifyArtifact.mjs <artifact> --assets rora-frontend/dist-mobile
```

`mobile:release` runs the web build (with the legal-artifact and
private-data-plane guards), `cap sync android`, `bundleRelease`, then opens the
archive and checks it against the profile before writing
`android/app/build/outputs/rora/release-provenance.json`.

### 6. Artifacts produced here

Provisional trial identity, produced 2026-09-23T21:03:09Z on Node 24.14.1,
Temurin JDK 21.0.12.1+1, Android SDK API 36 / build-tools 36.0.0, Gradle 8.14.3,
AGP 8.13.0. Applied identity: `com.rorasocial.trial`, versionName `1.0.0`,
versionCode `2` — matching the profile, which the build asserts.

| Artifact | Bytes | sha256 | Signing |
| --- | --- | --- | --- |
| `app-release.aab` | 19,804,369 | `9be93b031ef1bf6dee3a9ab1b1d175717d8b76ca6461bac81805946513f39574` | unsigned upload bundle |
| `app-release-unsigned.apk` | 20,757,269 | `4b3be5abbeb9bb2e4c1a92097024e823d4eeaddc8c8cfa825385cb1a6ba980c6` | genuinely unsigned |

Both carry 87 web assets, each hash-matching the built `dist-mobile`, and four
native libraries, every one 16 KB-aligned in both senses. Zero forbidden
private-data-plane findings inside the packaged assets. Zero issues reported.

**These are construction evidence, not store artifacts.** They carry a
provisional identity, they are unsigned, and nothing was installed or run on a
device.

### 7. Rollback boundary, stated honestly

Reverting the application code returns the code. It does **not** reverse the
migrations and it does not reverse data written under them.

| If you revert | What happens |
| --- | --- |
| Phase 7 code only, schema left applied | Safe. The extra function and index are unused by Phase 6 code; `phase6-actions-v1` still passes. |
| Phase 7 code **and** the Phase 7 migration | Safe only if no Phase 7 code is running. Dropping the function makes the preflight fail for a Phase 7 build, which is the intended behaviour. |
| Phase 6 or Phase 5 migrations | **Not a rollback.** Dropping `push_deliveries` or the receipts table discards queued work and the tombstones that stop deleted content being recreated by a retry. Restore from backup instead. |

Prerequisites before applying anything: a verified backup with a tested
restore, and the preflight passing against the intended release database.
Test the preflight against absent, present and version-mismatched isolated
schemas first — that is what `phase7ReleaseSchema.pgproof.mjs` does.

### 8. Track A overlaps, refreshed

Measured at the pre-parallel anchor `f8374869`. Track B has changed 582 paths,
Track A 132. **22 paths overlap**, unchanged from the Phase 6 count.

Phase 7 touched 39 paths, of which exactly **two** are in Track A's set:

| Path | Phase 7's change | Reconciliation |
| --- | --- | --- |
| `rora-frontend/src/main.jsx` | Two public routes and their imports | Purely additive. Take both sides' routes. |
| `shared/legal/release.json` | Source bindings only | Recompute after combining source. **Do not copy either branch's hashes over changed code.** |

Everything else Phase 7 changed — the push architecture, the native project,
the release scripts, the new pages, the tests — is Track B-only.

The Phase 6 bounded-reconciliation guidance stands unchanged: union the
account-deletion entries and verify every migration first; add Main result
routes and the server preflight around existing mounts; preserve Track A's
publication and founding hooks, the profile audience policy and
`outreachDraftGuard`; keep `/p/:token` on its intentional browser fallback
until the Track A renderer and its read-only restrictions are integrated.
Those newer Track A modules are not installed on this branch, so none of it was
attempted here. **No merge occurred and no shared-owner review is implied.**

### 9. Activation prerequisites that still block

- `shared/legal/release.json` has `activationAllowed: false` and 10 of 14
  requirements unmet. `scripts/checkLegalRelease.mjs` reports exactly four
  issues — `release_prerequisites_unresolved`, two selection mismatches and
  `release_evidence_incomplete` — and **no `source_mismatch`**. That is the
  intended steady state, and it was not weakened to get a green result.
- Apple token storage before Apple provider activation is unchanged: the
  migration is written and unapplied, so `/auth/providers` answers
  `apple: false` and the button is not offered.
- APNs keys, FCM configuration, `google-services.json`, seller accounts, signing
  keys and served association files do not exist. Follow the Phase 5
  configuration sequence in Phase 8.

---

## Part IV — Data, SDKs and store disclosures

This is the inventory the store forms are filled in from, reconciled against
actual source rather than against the previous inventory. Every row names where
the behaviour lives, so a reviewer can disagree with a specific line instead of
with the document.

Apple and Google define their terms differently and the two drafts below are
written separately on purpose. Google: **"'Collect' means transmitting data from
your app off a user's device"**, and transport encryption does not change that
answer — only end-to-end encryption does, and Rora has none. Apple's "linked"
turns on whether identifiers were stripped before collection, and its "tracking"
is specifically about third-party data for advertising or a data broker. A
service-provider transfer is neither automatically sharing nor automatically
tracking.

### 1. What leaves the device, and where it goes

| Data | Purpose | Where it goes | Linked to account | Retention and deletion | Where in source |
| --- | --- | --- | --- | --- | --- |
| Email address | Sign-in, account recovery, deletion reauthentication for provider-only accounts | Rora backend | Yes | Held with the account; purged on deletion | `rora` table; `DELETION_MANIFEST` |
| Display name, username, profile picture | The profile other people see | Rora backend | Yes | Same | `rora`, `profiledata` |
| Date of birth | Enforce the 16+ minimum; derive the age band that sets protective defaults for minors | Rora backend | Yes | Same; the derived band is re-checked daily | `shared/auth/birthdayPolicy.js`, `ageDerivativeRecheck.js` |
| Provider identifier (Google, Discord, Apple) | Sign-in | Rora backend; the system browser reaches the provider directly | Yes | Purged on deletion. The Apple refresh token, once its migration is applied, is sealed and used once at purge to call Apple's revoke endpoint | `oauth_identities`, `appleRevocationService.js` |
| Posts, comments, messages | The product | Rora backend | Yes | Purged on deletion; a message purge removes the sender's side of a thread | `rora_posts`, `rora_comments`, `main_messages` |
| Photos and videos the person chooses to share | The product | Rora backend and its media plane | Yes | Purged on deletion | Phase 4 transport |
| Call audio and video | Real-time calls | **A LiveKit SFU, directly from the device**, not through the Rora backend | Yes, by room | Relayed; Rora stores none. The deployment's own retention is a configuration fact this app cannot see | `useLiveKitRoom.js`; server `LIVEKIT_URL` |
| Verse impression and interaction events | Platform growth figures, rolled up nightly | Rora backend | Yes | Existing telemetry retention | `verseEvents.js` → `/rora/main/verses/event` |
| Push installation id and provider token | Deliver notifications | The token is **minted by APNs or FCM** when the device registers, the client transmits it to the Rora backend, and the backend addresses the provider with it on every dispatch. It is sealed at rest, never stored client-side, and kept out of logs, analytics and this document's examples — but it demonstrably reaches Apple and Google, because that is the only way a notification is delivered. **Corrected in the final closure pass:** this row previously read "the provider token never leaves the backend", which contradicted the Data safety draft in §5 of this same Part ("the push token reaches Apple or Google as the delivery provider") and would have been the wrong answer on both store forms. "Server-private" means protected from inappropriate disclosure, not that the token never reaches the provider | Yes, while attached | 90-day attachment TTL; detached when deletion is requested; purged at deletion | `pushInstallationModel.js`, `DELETION_MANIFEST` |
| Reports about other people | Safety | Rora backend | Kept with the reporter's identity removed after their account is deleted | Moderation retention | `content_reports`, `DISPOSITION.ANONYMISE` |
| GIF browsing and selection | Sending a GIF in a message | **Giphy's CDN, directly from the device.** The search itself is proxied by the Rora backend (`gifProxyService.js`), but the picker renders `<img src={gif.previewUrl}>` straight from `media*.giphy.com`, and choosing one fetches the bytes from Giphy in the browser before uploading them to Rora | Not linked by Rora; Giphy sees the device | Giphy's own | `GifPickerModal.jsx:184`, `gifProviderClient.js`, `mediaContract.js:272-278` |
| IP address and User-Agent | Unavoidable consequence of making requests | Rora backend; **and Google, on every cold launch**, because the app loads ten font families from `fonts.googleapis.com`/`fonts.gstatic.com`; **and Giphy, whenever the GIF picker is opened or a GIF renders**; and Pinterest's CDN for the default profile image | Not linked by Rora | Operational logs | `index.html`; `GifPickerModal.jsx`; `profileDefaults.js` |

#### Stays on the device

None of these is transmitted. They are listed because a data inventory that
only lists transmissions cannot answer "what is on my phone".

| Store | Holds | Bounds and clearing |
| --- | --- | --- |
| `rora.recovery.v1` | Authored draft text, submission intents, attachment *descriptors* (name, type, size, digest) — never file bytes, credentials, signed URLs, conversations or feed caches | 7 days since last save, 50 rows, 768 KiB; cleared on logout and account change |
| `rora.push.taps.v1` | Opaque event and binding ids with a processing status | 50 rows; 24h pending, 5 min completed. Not a read receipt |
| `rora.push.installation.v1` | The server-minted installation UUID only. **No device token is ever stored client-side** | Cleared on account reset |
| `rora.theme`, `rora.displayScale` | Appearance choices | Per device |
| `rora.main.recent-searches.v1:<userId>` | Recent search strings | Per device, per account |
| `rora:signup:register:draft*` | An in-progress signup form, including registration details | Cleared when signup completes |
| Camera captures and exported attachments | Files the person chose to capture or export | App cache namespace, wiped on init and on account reset; an exported copy handed to the OS is outside Rora's reach |

There is no IndexedDB, no `document.cookie` writing, and no Capacitor
Preferences plugin. Everything above is Web Storage inside the WebView origin.

### 2. SDKs, and what they actually do

Runtime dependencies only; dev dependencies do not ship.

| Package | Version | What it does here | Data behaviour |
| --- | --- | --- | --- |
| `@capacitor/core`, `/android`, `/ios` | 8.5.2 | The native shell | No collection of its own |
| `@capacitor/app` | 8.1.1 | Lifecycle and `appUrlOpen` | None |
| `@capacitor/browser` | 8.0.4 | System browser for OAuth and external links | The browser reaches the provider with the device's IP and existing cookies |
| `@capacitor/camera` | 8.0.2 | Capture, `saveToGallery: false` | Image stays in the app cache until sent or cleaned |
| `@capacitor/filesystem` | 8.1.3 | Staging explicit exports | Writes only under the app's own cache namespace |
| `@capacitor/push-notifications` | 8.1.2 | Registers for APNs/FCM | Yields the provider token, which goes to the Rora backend and no further |
| `@capacitor/share` | 8.0.2 | OS share sheet | Hands a validated canonical link, or a file the person downloaded, to an app they choose |
| `axios` | 1.18.0 | HTTP to the Rora backend | — |
| `livekit-client` | 2.17.2 | WebRTC calls, in the WebView | Opens a WebSocket and a media session **directly to the SFU** |
| `react`, `react-dom`, `react-router`, `lucide-react`, `ogl`, `react-hot-toast` | — | UI | No network |

**There is no analytics, crash-reporting, advertising or attribution SDK.** A
scan of the whole lockfile for the usual names returns nothing. None was added
to make a disclosure form easier to fill in.

**Native libraries that ship:** exactly one — `libdatastore_shared_counter.so`,
in four ABIs, pulled in transitively by `firebase-messaging` →
`androidx.datastore`. Verified 16 KB-aligned in the built artifact.

**Apple's listed SDKs:** Capacitor and Cordova are both on Apple's mandatory
privacy-manifest list. `@capacitor/ios` ships `PrivacyInfo.xcprivacy` for both.
The six plugins are not listed SDKs and correctly ship none. `IONFilesystemLib`
resolves at SPM install time and cannot be inspected from this tree — check it
when the archive is built.

### 3. Permissions, and when they are asked for

| Permission | Asked when | Never asked |
| --- | --- | --- |
| Notifications | Only from the explicit control in Settings (`SettingsPush.jsx`). `syncPush()` never prompts | At launch |
| Camera | The person taps Camera in the attachment sheet, or enables video in a call | — |
| Microphone | Joining a call. Video is off by default | — |
| Photos and files | **Never requested.** The OS document/photo picker grants access per selection; the app neither copies nor deletes the original | — |

`READ_MEDIA_*`, `WRITE_EXTERNAL_STORAGE`, location, contacts and calendar are
absent from the manifest and from the plist.

**Two iOS purpose strings are declared for an API the app never calls.**
`NSPhotoLibraryUsageDescription` and `NSPhotoLibraryAddUsageDescription` are in
`Info.plist`, but `devicePicker.js` calls `Camera.getPhoto` only with
`CameraSource.Camera` and `saveToGallery: false`, and file selection goes
through the document picker, which needs no purpose string. Nothing reads or
writes the Photos library. Apple does not reject for an unused string, but a
purpose string for a permission that is never requested is the kind of thing a
reviewer asks about. Either remove them, or keep them deliberately for a
planned Photos path and say which — an owner decision, not a build one.

---

### 4. Draft — Apple App Privacy

Enter in App Store Connect. **Data Used to Track You: none.** There is no
advertising, attribution or data-broker flow.

| Category / type | Linked | Purposes | Basis |
| --- | --- | --- | --- |
| Contact Info → Email Address | Yes | App Functionality | Account identity |
| Contact Info → Name | Yes | App Functionality | Display name |
| Identifiers → User ID | Yes | App Functionality | The account |
| Identifiers → Device ID | Yes | App Functionality | The push installation and its provider token |
| User Content → Photos or Videos | Yes | App Functionality | Uploaded media |
| User Content → Audio Data | Yes | App Functionality | Call media relayed via the SFU. Declared because this app cannot prove that deployment's retention |
| User Content → Other User Content | Yes | App Functionality | Posts, comments, messages, profile |
| Usage Data → Product Interaction | Yes | Analytics, App Functionality | Verse impression and interaction events |
| Other Data → Other Data Types | Yes | App Functionality | Date of birth, for the age minimum and minor defaults |

**Not declared, and why.** Location, Contacts, Health, Financial, Purchases,
Browsing History, Diagnostics, Surroundings, Body, Search History: no code
collects them. Search strings are sent to answer a search and the history is
kept only on the device. Sensitive Info: Rora does not solicit it, and with no
content-marking mechanism (see [Part V](#part-v--store-readiness-requirements-evidence-and-owner-decisions), D-2) there is no
sensitivity signal to report.

The bundled `PrivacyInfo.xcprivacy` carries the same set, plus
`NSPrivacyTracking false`, an empty `NSPrivacyTrackingDomains`, and the single
required-reason declaration `NSPrivacyAccessedAPICategoryFileTimestamp` /
`C617.1`. The App Privacy form and the manifest must keep saying the same
thing; if the archive's aggregated report adds a category, update both.

### 5. Draft — Google Play Data safety

Google's definitions, not Apple's. Everything below is **collected** because it
is transmitted off the device. Nothing is **shared** with a third party in
Google's sense except where marked: a service provider acting on Rora's
instructions is exempt from "shared", and the font CDN receives no user data
Rora collected — it receives a request.

| Category → type | Collected | Shared | Optional | Purposes |
| --- | --- | --- | --- | --- |
| Personal info → Name | Yes | No | Required | App functionality |
| Personal info → Email address | Yes | No | Required | App functionality, Account management |
| Personal info → User IDs | Yes | No | Required | App functionality |
| Personal info → Other info (date of birth) | Yes | No | Required | App functionality, Fraud prevention and compliance |
| Photos and videos → Photos, Videos | Yes | No | Optional | App functionality |
| Audio → Voice or sound recordings | Yes | **Yes** — relayed by the LiveKit SFU | Optional | App functionality |
| Messages → Other in-app messages | Yes | No | Optional | App functionality |
| App activity → Other user-generated content | Yes | No | Optional | App functionality |
| App activity → App interactions | Yes | No | Required | Analytics, App functionality |
| Device or other IDs → Device or other IDs | Yes | **Yes** — the push token reaches Apple or Google as the delivery provider | Required | App functionality |

No row is added for Giphy, Google Fonts or the Pinterest CDN: those receive a
request from the device, not user data Rora collected and passed on. They are
disclosed in §1 and in the privacy policy because the device contacts them, and
they are the reason D-5, D-6 and D-9 exist.

**Security section:** data is encrypted in transit; users can request deletion
both in-app and at the public web resource; Rora follows the Families policy
where applicable. **Do not tick "data is not collected" on the strength of TLS** —
Google is explicit that only end-to-end encryption exempts, and Rora has none.

**Data deletion URL for the form:** the `/delete-account` route, on the
production domain the owner chooses.

**Audio, stated carefully.** Call media is relayed in real time and Rora
retains none of it. Google's ephemeral-processing exemption is narrow — in
memory, no longer than needed to service the request — and it is the SFU
deployment, not this app, that determines whether it applies. Declaring it is
the honest answer until the deployment's retention is confirmed. If it is
confirmed to retain nothing, the owner may revisit this row citing the specific
configuration.

### 6. What changed since the Phase 6 inventory

Phase 6 added seven stores and described them in its handoff. This phase
reconciled that list against source and found three things the earlier
inventory did not say:

1. **Google Fonts.** Ten stylesheet loads from `fonts.googleapis.com` on every
   cold launch, in the native bundle. It is a third-party disclosure and a
   startup dependency; see D-5.
2. **The Pinterest CDN default avatar.** A per-render third-party request from
   `profileDefaults.js`; see D-6.
3. **Verse impression events are transmitted**, not merely buffered locally.
   `rora.main.verses.impressions.v1` is a dedupe cache in front of a POST to
   `/rora/main/verses/event`. That is why Product Interaction / App interactions
   appears in both drafts above.
4. **Giphy.** The GIF search is proxied server-side, which is easy to mistake
   for the whole story — but the picker's thumbnails and the chosen GIF's bytes
   come straight from `media*.giphy.com` to the device. Found while drafting the
   listing, not while drafting this inventory, which is its own lesson about
   where an omission hides.

No policy text, legal selection or activation flag was changed. If the owner
accepts D-5 and D-6, the disclosures above lose two third-party rows.

---

## Part V — Store readiness: requirements, evidence and owner decisions

Every requirement below was read from the official page on **September 23,
2026** and the source URL is given. Requirements move; re-read them before
submitting. Where a widely-repeated "requirement" turned out not to be in the
published text, it is marked — an unsourced rule is not a rule, and building to
one wastes effort that a real one needs.

**Evidence tiers.** `source` = the code exists and was read. `local` = exercised
on this host against real handlers or a browser. `artifact` = read out of the
built APK/AAB. `absent` = not implemented. `owner` = a decision or an account
action nobody but the account holder can take. Nothing here is device-verified;
that is Phase 8.

---

### 1. Apple

| # | Requirement | Source | Rora today | Evidence | Remaining |
| --- | --- | --- | --- | --- | --- |
| A1 | Built with Xcode 26+ / iOS 26 SDK. In force since 2026-04-28. | [upcoming-requirements](https://developer.apple.com/news/upcoming-requirements/) | iOS project targets iOS 15 deployment, SPM-pinned Capacitor 8.5.2. Never compiled. | source | **Mac + Xcode 26.** Phase 8. |
| A2 | iOS 13+ deployment target. In force since 2026-09-09. | same | `IPHONEOS_DEPLOYMENT_TARGET = 15.0`. | source | Satisfied. |
| A3 | Privacy manifest with `NSPrivacyTracking`, `NSPrivacyTrackingDomains`, `NSPrivacyCollectedDataTypes`, `NSPrivacyAccessedAPITypes`. | [app-privacy-configuration](https://developer.apple.com/documentation/bundleresources/app-privacy-configuration) | **Written this phase.** `ios/App/App/PrivacyInfo.xcprivacy` now declares all four keys, 8 collected data types and the FileTimestamp reason. | source | Xcode's aggregated privacy report at archive time is the only check that sees the compiled SPM dependency. Phase 8. |
| A4 | Required-reason APIs declared with an approved reason. | [required-reason-api](https://developer.apple.com/documentation/BundleResources/describing-use-of-required-reason-api) | `FileTimestamp` / `C617.1` only — `@capacitor/filesystem` reads modification dates for files the app wrote. UserDefaults, DiskSpace, SystemBootTime and ActiveKeyboards are **deliberately not declared**: a search of every shipped plugin's Swift source found no use. | source | If the archive's report names a category, add it **with the reason that matches the actual call**. Do not paste an approved code to clear a warning. |
| A5 | Listed third-party SDKs must ship a privacy manifest, and a signature when used as a binary dependency. | [third-party-SDK-requirements](https://developer.apple.com/support/third-party-SDK-requirements/) | **Capacitor and Cordova are both on Apple's list.** `@capacitor/ios` ships `PrivacyInfo.xcprivacy` for both `Capacitor` and `CapacitorCordova`. The six plugins are not listed SDKs and ship none, which is correct. | source | Verify the resolved SPM package's signature at archive time. Phase 8. |
| A6 | 5.1.1(v): account deletion offered **within the app**; deactivation alone is insufficient; covers shared UGC. | [offering-account-deletion](https://developer.apple.com/support/offering-account-deletion-in-your-app/) | Settings → Delete account. Reauthenticates by password, or by emailed code for provider-only accounts. 30-day recovery, then `purge_account_database_v2` walks a 102-entry manifest. Deactivation exists and is a separate, clearly-labelled thing. | local | **The purge cannot complete unattended** — see §3, D-1. |
| A7 | 1.2: filter objectionable material; report mechanism with timely responses; block abusive users; published contact. | [review guidelines](https://developer.apple.com/app-store/review/guidelines/) (§1.2, §1.5) | Report: profile, individual DM, Verse DM and Verse chat messages — all four already live — **and now Main posts, comments and replies**, which had no caller at all. Block and restrict via `user_blocks`. Contact published at `/contact`. Moderation queue and appeals in the admin portal. Hard-policy reasons escalate without a threshold. | source, local | Filtering — see §3, D-2. |
| A8 | The 24-hour action expectation and the EULA no-tolerance clause. | **Not in the published guideline.** Found only in App Review's rejection template, quoted in a developer post on Apple's forum. | Terms prohibit the conduct; no stated SLA. | — | Treat as real anyway: add the clause and an SLA the operator can meet. Owner. |
| A9 | 4.8 **Login Services** — a third-party login for the primary account requires an equivalent option limiting collection to name and email, allowing a private email, and not collecting interactions for ads. | [review guidelines](https://developer.apple.com/app-store/review/guidelines/) (§4.8) | Google and Discord are live. Apple's routes are fully written but **inert**: `appleStorageReady()` probes `oauth_identities.provider_refresh_token_enc`, the migration is unapplied, so `/auth/providers` answers `apple: false`. | source | **Blocking.** Apply `TRACK_B_2026-09-22_apple_revocation_token.sql`, register the Apple Services ID and key, set `VITE_AUTH_APPLE_ENABLED=1`. Owner + shared review. Note the exception is "**exclusively** your own systems" — email/password plus Google does not qualify. |
| A10 | Age rating questionnaire, new tiers, **social-media questions required from September 2026**. | [news/tlur8uvi](https://developer.apple.com/news/?id=tlur8uvi), [age-ratings](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/) | Signup minimum is 16, enforced in `shared/auth/birthdayPolicy.js` and re-read on every authenticated request. | local | **Owner, and urgent.** Answer the social-media questions; expect the Social Media descriptor and the Time Allowance category. UGC alone does not calculate to 16+ — use *Override to Higher Age Rating*, which ASC makes mandatory when the EULA sets a higher minimum. |
| A11 | 5.1.4: an app that can share a minor's personal information needs a privacy policy and children's-privacy compliance. | [review guidelines](https://developer.apple.com/app-store/review/guidelines/) | 16- and 17-year-olds get protective defaults: friends-only profile and DMs, friends-of-friends requests, personalisation off (`agePrivacyDefaults.js`). Policy published at `/privacy`. | source | Confirm the in-effect policy text covers it — see §3, D-4. |
| A12 | `ITSAppUsesNonExemptEncryption`. | [complying-with-encryption-export-regulations](https://developer.apple.com/documentation/Security/complying-with-encryption-export-regulations) | **Set to `false` this phase**, on the evidence that the app links no proprietary crypto: platform TLS and WebRTC DTLS-SRTP only. | source | **Owner confirmation.** It is an export statement, and it is theirs to make. A BIS year-end self-classification report may still apply. |
| A13 | App Privacy disclosure. | [app-privacy-details](https://developer.apple.com/app-store/app-privacy-details/) | Drafted, evidence-linked, in [Part IV](#part-iv--data-sdks-and-store-disclosures). | source | Owner enters it in App Store Connect. |
| A14 | 1.3 Kids Category. | [review guidelines](https://developer.apple.com/app-store/review/guidelines/) | Not applicable and deliberately avoided; it is only offered at 4+/9+ and the selection cannot be undone after approval. | — | Do not select it. |

### 2. Google Play

| # | Requirement | Source | Rora today | Evidence | Remaining |
| --- | --- | --- | --- | --- | --- |
| G1 | Target API 36 for new submissions. Gate passed 2026-08-31. | [target-sdk](https://support.google.com/googleplay/android-developer/answer/11926878) | `targetSdkVersion = 36`, `compileSdk 36`, min 24, AGP 8.13.0, Gradle 8.14.3, JDK 21. | artifact | Satisfied. |
| G2 | 16 KB page size for any app shipping native code. | [page-sizes](https://developer.android.com/guide/practices/page-sizes) | **Verified, satisfied.** One `.so` ships — `libdatastore_shared_counter.so`, pulled in transitively by firebase-messaging → androidx.datastore — in four ABIs. Every PT_LOAD segment is `0x4000`, and each is stored uncompressed at a 16384-aligned offset in the APK. | artifact | Keep it verified: `scripts/mobile/verifyArtifact.mjs` asserts both on every release build. |
| G3 | Data safety form. | [data-safety](https://support.google.com/googleplay/android-developer/answer/10787469) | Drafted in [Part IV](#part-iv--data-sdks-and-store-disclosures), using Google's definitions rather than Apple's. TLS does **not** make data uncollected; only end-to-end encryption does, and Rora has none. | source | Owner enters it. |
| G4 | Account deletion: an in-app path **and** a web resource that is functional, prominent, names the app or developer, and does not send the user back to the app. | [account-deletion](https://support.google.com/googleplay/android-developer/answer/13327111) | In-app path in Settings. **`/delete-account` written this phase**: public, gate-exempt, names Joshua Nyamori and Rora, and gives an email request route for someone who cannot sign in. Deliberately no unauthenticated deletion endpoint — see §4. | local (rendered signed-out, 316 words, both routes present) | Publish the URL and enter it in the Data safety form. Owner. |
| G5 | Child Safety Standards: published standards, in-app mechanism, CSAM handling, NCMEC process, designated contact. Applies to every Social-category app. | [CSAE policy](https://support.google.com/googleplay/android-developer/answer/9878809) | **`/child-safety` written this phase**: prohibits CSAE explicitly, names the in-app report route, states the removal and NCMEC-reporting position, links cybertip.org, names Rora and the operator. | local | **Blocking, and owner-only.** Name the child safety point of contact in Play Console, and establish the NCMEC reporting process before certifying. The page deliberately does **not** name a contact, because inventing one would be a public commitment to a capability nobody has. |
| G6 | UGC: report content, report users, block users, all in-app; terms accepted before uploading. | [UGC policy](https://support.google.com/googleplay/android-developer/answer/9876937) | Report user ✔, block user ✔, report a message ✔ (already live for Main DM, Verse DM and Verse chat). **Report a post or a comment — added this phase**; those two subject types had no caller. Terms acceptance is a hard gate: `requireAuth` answers 403 `legal_acceptance_required` until both current documents are accepted. | source, local | Filtering — see §3, D-2. |
| G7 | Play App Signing; upload key is self-generated. | [play app signing](https://support.google.com/googleplay/android-developer/answer/9842756) | No keystore exists, by design. The release build produces a genuinely unsigned artifact and `RORA_REQUIRE_SIGNING=1` turns that into a build failure. | artifact | Owner generates an RSA 2048+ upload key valid past 2033-10-22. |
| G8 | Quantum-ready hybrid signing gives **three** key fingerprints, all of which must be registered with API providers and in `assetlinks.json`. | [play app signing](https://support.google.com/googleplay/android-developer/answer/9842756) | **`associations.mjs` now takes a list** of fingerprints and de-duplicates them; it took exactly one before. | source | Owner copies all three from Play Console. Registering one is the failure that looks like a routing bug: App Links stop verifying on whichever devices got the other signature. |
| G9 | Closed test: 12 testers, opted in continuously for 14 days, for personal accounts created after 2023-11-13. | [closed testing](https://support.google.com/googleplay/android-developer/answer/14151465) | Not started, and correctly not started here. | — | **This sets the earliest possible submission date.** 14 continuous days plus up to 7 days' review. No Google page affirmatively exempts organization accounts; an organization account needs a D-U-N-S number with its own lead time. Owner decides account type first. |
| G10 | App Links verification. | [page-sizes / app links](https://developer.android.com/training/app-links/verify-android-applinks) | `autoVerify="true"` on `${trialLinkHost}`, which defaults to the reserved `mobile-trial.invalid`. Verification cannot succeed until a real host serves `assetlinks.json`. | source | `RORA_LINK_HOST` at build time plus the served file. Owner. |

### 3. Decisions the owner has to make

Each of these is a real product or legal choice. Concrete options are given so
the decision can be made rather than researched again.

**D-1 — Account deletion cannot complete unattended.**
`accountCleanupService.js:19-30` refuses to purge until an `account_copy_reviews`
row records a completed copy inventory, and `assert_admin_erasure_ready_v1`
requires a staff-note and audit review. Both raise rather than proceed. After
day 30 the account stays hidden and the sweep retries indefinitely. Apple
accepts asynchronous deletion *if the timeline is stated and completion is
confirmed*, so this is not automatically a rejection — but "30 days" published
against an unbounded manual step is a promise the code cannot keep.
*Options:* (a) commit to performing the review inside a stated window and
publish that window; (b) automate the copy-inventory review for accounts with
no retained copies, leaving the manual path for the ones that have them;
(c) publish a longer, honest timeline. **(b) is the recommendation** — it makes
the common case complete on its own and keeps the gate where it matters.

**D-2 — There is no content-filtering mechanism.**
**PARTLY RESOLVED in the final closure pass: the author-applied warning is
connected end to end. See that report's §3.**
Both stores require filtering objectionable material from being posted. Rora's
enforcement is entirely reactive: report, review, remove. A `feed.showSensitive`
toggle and a blur renderer exist, but nothing ever marks anything sensitive —
`verseService.js:5278` hardcodes `sensitive: false`, there is no column, and no
composer control. The toggle is a control over a signal that does not exist.

Two corrections: the path is `backend-logic/verseArch/verseService.js`, not
`roraArch/`. And **there was already a composer control — two of them.**
`postCuration.jsx:1393` and `AestheticPhoneComposer.jsx` have both offered
"Mark as NSFW" for a long time, and both write `metadata.contentWarning` on the
post. What was missing was the projection from that stored value to the
`item.sensitive` the blur reads, so the author's mark was accepted, stored
faithfully, and then ignored by every reader. Option (a) was therefore not
"build the feature" but "join the two halves that were already built", which is
what the closure pass did — with no column and no migration.
*Options:* (a) ship an author-applied content warning: a `sensitive` column, a
composer control, and the existing blur — small, honest, and makes the existing
toggle mean something; (b) add automated screening on upload, which is a
provider decision with cost and accuracy trade-offs; (c) submit with reactive
moderation only and argue timeliness. **(a) is the recommendation**, and it is
the smallest thing that turns an existing dead control into a real one.

**D-3 — Mature content and the age rating.**
Rora has historically allowed marked mature content at a 16+ signup minimum.
With D-2 unresolved there is no marking, so there is nothing to gate and
nothing to disclose accurately. Apple's questionnaire and Play's content rating
both ask. Answering "no mature content" while permitting it in the Terms would
be false; answering "yes" without a filter invites a rejection under 1.2.
**Resolve D-2 first; the rating answer follows from it.** No reviewer-only
behaviour and no post-review content switch — both are grounds for removal.

**D-4 — The in-effect Privacy Policy does not mention OpenAI.**
Carried from earlier work: only the parked r6 revision discloses the AI
processing, and `activationAllowed` is `false` with 10 of 14 prerequisites
unmet, so the served pair remains 2026-03-12 / 2026-09-05. Both stores require
the disclosed policy to match actual behaviour.
*Options:* (a) close the remaining prerequisites and activate the reviewed
pair; (b) publish a narrower amendment covering the processing only.
Either way this is the legal owner's call, and **Phase 7 changed no policy
text, no selection and no activation flag.**

**D-5 — Google Fonts on every cold launch.**
`index.html` loads ten font families from `fonts.googleapis.com` /
`fonts.gstatic.com`, and the native build does not strip them. Every launch
discloses the device's IP and User-Agent to Google before the person has done
anything, it is a startup dependency on a network the app may not have, and it
is a known GDPR sore point. It must be disclosed if it stays.
*Recommendation:* self-host the font files in the bundle. It is a contained
build change, it removes a third-party disclosure entirely, and it makes cold
launch work offline. Not done here: it touches the shared web build and is not
a distribution-blocking defect.

**D-6 — `i.pinimg.com` as the default profile image.**
`profileDefaults.js` hotlinks Pinterest's CDN for the fallback avatar. Every
profile render without a picture is a request to a third party, and the asset is
not rights-cleared for this use. *Recommendation:* bundle a local default.
Small, and it removes both a disclosure and a dependency.

**D-7 — LiveKit has no client-side origin allow-list.**
`useLiveKitRoom.js` connects to whatever `wsUrl` the backend returns, validating
only that the string is non-empty. The backend is the authority and the value
comes from `LIVEKIT_URL`, so this is defence in depth rather than a live hole —
but the disclosure needs the actual production value named, and the client
should refuse an unexpected origin.

**D-8 — The Main composer is not mounted.**
**RESOLVED in the final closure pass: mounted. See that report's §1.**
`src/main/composer/` — the overlay, its steps, its hooks — has **zero inbound
references anywhere in `src/`**. `MainComposerOverlay` is the only consumer of
`useComposerState` and `useContentCreate`; nothing renders it. `composerOpen` is
set in `MainContext` and read by no renderer, and the "Create on Main" control
at `OverviewSection.jsx:4410` leads nowhere.

Three corrections the closure pass had to make to this entry:

- **There are two dead controls, not one.** `VersePreviewPage.jsx:898` carries a
  second "Create on Main" button into the same void. Both sit in tablet action
  pills, which is why the dead one was not obvious: their sibling
  `setVerseSettingsOpen` *is* live.
- **The tree-shaking evidence was invalid.** This entry offered "`draft:main-composer:1`
  does not appear in `dist-mobile`" as proof. That key is built at runtime —
  `useDurableDraft.js:10` is ``const key = scope ? `draft:${scope}` : null``  —
  so the literal string can never appear in any bundle, mounted or not. The
  conclusion was right and the evidence for it proved nothing, which is the same
  category of error as the Phase 6 proof this entry criticises.
- **Main posting was never retired.** `POST /rora/main/content/create` is mounted
  at `mainController.js:1245` behind a complete 727-line service, and
  `ProfileSection.jsx` reads, likes, comments on, edits comments on, deletes and
  batch-deletes Main posts today. Users could delete Main posts they had no way
  to create. The entry was severed by `dabb08a5` "rora main realignment v1",
  which removed the render from `MainShell` and left `.main-top-create-btn`
  styled in `main.css` — including its responsive and per-section rules — for a
  button that no longer existed.

This matters twice over. A reviewer looking for "how do I post" on Main will not
find it, and Phase 6 reported the Main composer as a connected durable-draft
surface with a browser proof — that proof exercised the component, not the app.
*Options:* (a) mount it, if it is finished; (b) remove the dead control and the
dead directory, and say posting happens inside a Verse. **Decide before the
listing copy is finalised** — the draft already avoids claiming Main posting for
this reason.

**D-9 — Giphy is a direct third-party flow.**
The GIF search is proxied server-side, which makes it easy to assume the whole
feature is. It is not: the picker renders thumbnails straight from
`media*.giphy.com`, and choosing a GIF fetches its bytes from Giphy in the
browser. Giphy sees the device's IP and User-Agent whenever the picker is
opened. It is disclosed in the inventory; the in-effect Privacy Policy should
name it. *Recommendation:* proxy the media through the existing gateway as the
search already is, or disclose it explicitly. Same shape as D-5 and D-6.

**D-10 — iPad.**
`TARGETED_DEVICE_FAMILY = "1,2"` claims iPhone and iPad. Apple will require
iPad screenshots and will review the app on an iPad, and no layout work has been
done or tested for one. *Options:* (a) set it to `"1"` and ship iPhone-only;
(b) keep iPad and budget the layout and screenshot work. **(a) is the
recommendation** for a first submission.

**D-11 — Two unused iOS purpose strings.**
`NSPhotoLibraryUsageDescription` and `NSPhotoLibraryAddUsageDescription` are
declared, and nothing in the app reads or writes the Photos library — capture is
`CameraSource.Camera` with `saveToGallery: false`, and file selection uses the
document picker. Remove them, or keep them deliberately for a planned path.

**D-12 — Age assurance in regulated regions.**
Apple requires an age check in Texas, Brazil, Australia, Singapore, Utah and
Louisiana, through the Declared Age Range API. There is no web equivalent; it
needs a native plugin bridge. *Options:* (a) build the bridge; (b) exclude
those regions at launch. The launch region list is an owner decision and no
region has been selected.

### 4. What Phase 7 deliberately did not build

**An unauthenticated deletion endpoint.** The obvious reading of Play's web
requirement is a delete button on a web page. That is an endpoint that destroys
accounts with whatever check is bolted on afterwards. Google's own policy
accepts "a customer service email or a form they can submit a request through",
and Rora already has a deletion flow that reauthenticates properly. The page
uses the accepted mechanism and invents no new way to delete a stranger's
account.

**An appointed child safety contact.** Play requires a named individual.
Naming one is a decision about a real person with the authority to speak for
the operator. The page states what Rora does and does not name a contact.

**Any legal text, selection or activation change.** The catalog's `current`
pair, `intendedSelection`, `requirements` and `activationAllowed` are untouched.
`scripts/checkLegalRelease.mjs` still reports exactly the four known activation
issues and no `source_mismatch`.

**Monetization.** There is none in the codebase — no payment SDK, no IAP, no
entitlement check, no paid tier. The listing drafts say the app is free, because
it is. Nothing speculative was added to make a form easier to answer.

---

## Part VI — Store listing and reviewer access

**This is a DRAFT.** Nothing here has been submitted, and nothing here should be
submitted unchanged. Every string is a proposal the owner edits, approves or
replaces; every identifier in it is provisional; several fields are deliberately
left blank because only the account holder can fill them.

Written against source in this worktree. Read
[Part V](#part-v--store-readiness-requirements-evidence-and-owner-decisions) first — it states what is
and is not implemented, and this document is only as true as that one.
Companion: [Part IV](#part-iv--data-sdks-and-store-disclosures) for
the privacy forms.

---

### 1. Status, and how to use this draft

#### What this is

Listing copy, category and keyword proposals, URL field values, reviewer notes,
a screenshot plan and a reviewer-access plan. It is the text side of
submission. It is not a submission checklist — the requirement tables live in
[Part V](#part-v--store-readiness-requirements-evidence-and-owner-decisions), and the blocking items there (A9 Apple login
services, A10 age rating, G5 child safety contact, G7 upload key, G9 closed
testing) are not restated as if this document could close them.

#### The rule every line here follows

Only behaviour that exists in this repository is described. Where a claim would
have been attractive but unprovable, it was dropped rather than softened.
Specifically, this draft does **not** say that Rora works offline, that calls
continue in the background, that anything is end-to-end encrypted, that the app
is fast on any device, or that anything is powered by AI. It does not describe
Sign in with Apple, because that route is inert. It does not describe content
filtering or sensitivity controls, because there is no mechanism that marks
anything as sensitive.

#### Three things about this app that change the copy, and that a reviewer will hit

Each was found by reading the source, each contradicts the obvious reading of
the product, and each is load-bearing for a section below.

1. **There is no way to post to Main.** The full Main composer exists
   (`rora-frontend/src/main/composer/MainComposerOverlay.jsx` — three steps,
   280-character text posts or up to six images/videos) and **nothing imports
   it**. `composerOpen` is set in `main/MainContext.jsx:42,241` and never read by
   anything that renders. The one button that would open it — "Create on Main"
   at `main/sections/OverviewSection.jsx:4410-4420` — calls
   `setComposerOpen(true)` and is a dead control. Consistent with that, the
   backend hard-codes every profile to `contentModel: "profile_verse_library_v1"`
   (`backend-logic/roraArch/mainController.js:675,2236`), which strands the
   legacy Main timeline branch at `ProfileSection.jsx:5651+`, and four inbox
   event types (`post_liked`, `tweet_liked`, `post_commented`, `tweet_replied`)
   are marked `retired: true` (`main/inbox/inboxEventRegistry.js:41-44`).
   **Writing and posting happen inside a Verse**, where the Reader, Showcase and
   Channel Hub composers are mounted. The listing copy says so, and the reviewer
   notes say so, because a reviewer hunting for a compose button and not finding
   one concludes the app is broken.
2. **Three of the four built-in Verse templates are "Coming soon".**
   `main/utils/verseAvailability.js:13-37` gates on a `readiness` field;
   `verses/configs/aesthetics.js:3` is `live`, and `anime.js`, `tech.js` and
   `car.js` are all `scaffold`, which renders a "Coming soon" tag and blocks the
   route. Any key absent from that map defaults to `live`, so **user-created
   Verses are unaffected** — but the built-in ones are what a reviewer taps
   first. Keep them out of the screenshots and name them in the reviewer notes.
3. **The blocked-accounts list lives under `/verse-settings`, not `/settings`.**
   `main/verseSettings/components/BlocksSection.jsx`, wired at
   `main/verseSettings/VerseSettingsPage.jsx:43-46,594`. A reviewer looking in
   Settings will not find it and may report "no way to unblock".

#### What the owner must change before anything is entered

| Field | Draft value | Why it cannot stand |
| --- | --- | --- |
| Bundle / application ID | `com.rorasocial.trial` | **Provisional.** `capacitor.config.ts:15`, `android/app/build.gradle:20`. A store ID is permanent once registered; choose it deliberately. Release identity comes from `RORA_APP_ID` / `RORA_APP_NAME`, validated by `scripts/mobile/releaseProfile.mjs`. |
| Display name on the device | `Rora Trial` | **Provisional.** `capacitor.config.ts:16`, `ios/App/App/Info.plist:16` (`CFBundleDisplayName`). It is the name under the icon, and it is not the store listing name. |
| Version / build | `1.0` / `1` | `android/app/build.gradle:23-24`, iOS `MARKETING_VERSION` / `CURRENT_PROJECT_VERSION`. Bind real numbers to the release artifact. |
| Domain for every URL field | none chosen | §6. No production host is named anywhere in this document, because none has been selected. |
| App icon and splash | Capacitor defaults still in the projects | `docs/mobile/README.md` records final icons and splash as later release work. Store assets (Apple 1024×1024, Play 512×512, the 1024×500 feature graphic) do not exist. |
| Store listing name and subtitle | §2 options | Pick one. |
| Age rating answers | not entered | A10. The social-media questions are now required, and the 16+ minimum in the EULA forces *Override to Higher Age Rating*. |
| Child safety point of contact | deliberately absent | G5. `/child-safety` names no contact on purpose; Play Console demands one. |
| `ITSAppUsesNonExemptEncryption` | set `false` at `Info.plist:78` | The plist's own comment (`:66-76`) says the account holder must confirm it. It is an export statement, and it is theirs to make. |

#### Things in this draft that are true but not device-verified

The listing describes **voice and video calls** from a message thread. Both
buttons are live at `rora-frontend/src/main/messages/MessagesSection.jsx:3392-3423`,
backed by `main/messages/vc/` and `livekit-client` 2.17.2 — and **no call has
ever run on a phone**. `docs/mobile/device-evidence.md` lists it as an
outstanding journey, and background calling and a system call UI are explicitly
out of scope there. If Phase 8 finds calls unusable, delete that line from both
descriptions.

(Note for anyone tracing this: `main/messages/components/MessageView.jsx` also
contains call controls and is **dead code** — zero inbound references. The live
header is the one in `MessagesSection.jsx`.)

Push notifications are the same shape in reverse: the code is complete, no
Firebase project and no APNs key exist (`links-and-push.md`), and the
descriptions therefore promise nothing about notifications.

Realtime messaging is **off unless `VITE_RORA_REALTIME` is set**
(`MessagesSection.jsx:460-462`); the fallback is polling at 4.5 s in the open
thread, 15 s for the list, 60 s in the background. The copy never says
"instant", "live" or "realtime" for that reason. Even with the flag on, that is
a claim about a server, not about a device, and it should stay out of a listing.

#### Two corrections the disclosure documents need

Not fixed here, because this document changes no other file. Both belong in
[Part IV](#part-iv--data-sdks-and-store-disclosures) before either privacy form is entered.

- **Giphy is an undisclosed third-party flow.** GIF search and trending are
  proxied through the Rora backend
  (`backend-logic/roraArch/services/gifProxyService.js`), but the GIF *bytes*
  are fetched by the device straight from Giphy's CDN — `media.giphy.com`,
  `media0-4.giphy.com` and `i.giphy.com` are all in the media allowlist
  (`backend-logic/mediaArch/mediaContract.js:272-278`). Every rendered GIF
  discloses the device's IP and User-Agent to Giphy. The disclosure inventory
  currently names only Google Fonts and the Pinterest CDN as per-render
  third-party requests.
- **"Declared and not used: nothing" is overstated.**
  [Part IV](#part-iv--data-sdks-and-store-disclosures) says so, while `ios/App/App/Info.plist:10`
  declares `NSPhotoLibraryUsageDescription` and no app code calls the photo
  library API — the WebView file input uses the system picker, which needs no
  authorization on iOS 14+. `NSPhotoLibraryAddUsageDescription` is justified by
  the share-sheet save path. "Declared conservatively" is the honest answer; the
  current sentence is not.

---

### 2. App name, subtitle, short description

Apple: name 30 characters, subtitle 30 characters. Play: title 30 characters,
short description 80 characters. Counts below are exact, measured on the strings
as written (an em dash is one character).

#### Apple — app name (max 30)

| # | String | Chars | Note |
| --- | --- | --- | --- |
| A | `Rora` | 4 | Cleanest. Search visibility rests entirely on the subtitle and keywords. |
| B | `Rora: Communities` | 17 | Says what it is at a glance. Recommended while the name has no recognition. |
| C | `Rora — Your Communities` | 23 | Same idea, warmer, uses more of the budget than it earns. |

#### Apple — subtitle (max 30)

| # | String | Chars | Note |
| --- | --- | --- | --- |
| A | `Communities, each its own` | 25 | Closest to the product's actual difference. |
| B | `A profile for every place` | 25 | Leads on subaccounts, the second real difference. |
| C | `Make yourself at home` | 21 | The approved landing narrative's own words ("Find it. Make it. Make yourself at home."). Warm, less informative. |

Recommended pairing: name **B**, subtitle **A**. Between them they say
"communities" once and "each its own" once, which is the whole pitch.

#### Play — title (max 30)

| # | String | Chars |
| --- | --- | --- |
| A | `Rora` | 4 |
| B | `Rora: Communities` | 17 |
| C | `Rora — Communities & Verses` | 27 |

C uses a word ("Verses") nobody searching Play knows yet. Prefer B.

#### Play — short description (max 80)

| # | String | Chars |
| --- | --- | --- |
| A | `Communities that each look their own way, and a profile for each one.` | 69 |
| B | `A social app made of Verses: communities with their own look and layout.` | 72 |
| C | `Join a community, start one, and be someone different in each of them.` | 70 |

A is recommended: it is the only one that needs no vocabulary the reader does
not already have.

---

### 3. Full description

Both stores allow 4000 characters. Both drafts are well inside that, on purpose
— a description nobody finishes is not longer, it is shorter.

#### Apple — App Store description (2761 characters)

```
Rora is a social app made of Verses.

A Verse is a community, like a Discord server or a subreddit. The difference: each one gets its own look and layout, built for what it is about. A photo community can be a gallery wall. A writing group, a reading room. A friend group, a set of chat rooms.

THREE KINDS OF VERSE OPEN IN THIS APP
- Reader, for writing. Works and long pieces, in one of three reading layouts: Ink Archive, Reading Room or Broadsheet.
- Showcase, for finished visual work: Home Rail, Exhibition Promenade or Catalogue Cabinet.
- Channel Hub, for conversation in rooms and channels: Switchboard, Stage Forward Rail or Community Map.

Each kind carries its own way of adding to it: a work in a Reader, a piece with its medium and statement in a Showcase, a message in a channel.

A PROFILE FOR EACH PLACE
Joining a Verse gives you a subaccount there: a profile just for that community, with its own name, picture and bio. One Rora account holds them all. Overview lays them side by side, so you can see who you are in each place and jump straight in.

THE REST OF RORA
- Feed. New posts from every Verse you joined arrive in one stream, grouped by where they came from. Like, comment, reply, save, share, or step into the Verse.
- Messages. Direct messages and group threads, with attachments, GIFs and replies. Voice and video calls from the thread. Look Into collects the conversations inside your Verses.
- Verse Hub. Every Verse you are in, and a library of public ones you can look inside before joining. Invite-only Verses need an invite from a member.
- Profile. Your subaccounts, your Verses, and what you have published in them.
- Search for people and Verses, an inbox of what happened while you were away, and settings for who can reach you.

SAFETY AND CONTROL
Report an account, a post, a comment or a message, and say why. Block or restrict someone; blocking also ends the friendship and takes you out of each other's search and member lists. Set your profile to public, friends or private, and choose who can message you and who can send friend requests. Accounts under 18 start with restricted audiences. Delete your account from Settings, with 30 days to change your mind.

WHERE RORA IS EARLY
Everything you write or post goes inside a Verse; there is no separate place to post to on your own. Some Verses are built on layouts this version of the app cannot show, and it says so and offers to open them on the web rather than guessing. Rora needs an internet connection; there is no offline mode. You need an account, and you must be 16 or older to make one.

Free, with no ads, no in-app purchases and no subscriptions. No advertising, analytics or attribution SDKs are built into the app.

Rora is operated by Joshua Nyamori.
```

#### Play — full description (2819 characters)

```
Rora is a social app made of Verses.

A Verse is a community, like a Discord server or a subreddit. The difference: each one gets its own look and layout, built for what it is about. A photo community can be a gallery wall. A writing group, a reading room. A friend group, a set of chat rooms.

Three kinds of Verse open in this app:

- Reader, for writing. Works and long pieces, in one of three reading layouts: Ink Archive, Reading Room or Broadsheet.
- Showcase, for finished visual work: Home Rail, Exhibition Promenade or Catalogue Cabinet.
- Channel Hub, for conversation in rooms and channels: Switchboard, Stage Forward Rail or Community Map.

Each kind carries its own way of adding to it: a work in a Reader, a piece with its medium and statement in a Showcase, a message in a channel.

A profile for each place

Joining a Verse gives you a subaccount there: a profile just for that community, with its own name, picture and bio. One Rora account holds them all, and the Overview screen lays them side by side.

The rest of Rora

- Feed. New posts from every Verse you joined arrive in one stream, grouped by where they came from. Like, comment, reply, save, share, or step into the Verse.
- Messages. Direct messages and group threads, with attachments, GIFs and replies. Voice and video calls from the thread. Look Into collects the conversations inside your Verses.
- Verse Hub. Every Verse you are in, and a library of public ones you can look inside before joining. Invite-only Verses need an invite from a member.
- Profile. Your subaccounts, your Verses, and what you have published in them.
- Search for people and Verses, an inbox of what happened while you were away, and settings for who can reach you.

Safety and control

Report an account, a post, a comment or a message, and say why. Block or restrict someone; blocking also ends the friendship and takes you out of each other's search and member lists. Set your profile to public, friends or private, and choose who can message you and who can send friend requests. Accounts under 18 start with restricted audiences. You can delete your account from Settings, with 30 days to change your mind, and a public page explains both routes, including one for anyone who can no longer sign in.

Where Rora is early

Everything you write or post goes inside a Verse; there is no separate place to post to on your own. Some Verses are built on layouts this version of the app cannot show, and it says so and offers to open them on the web rather than guessing. Rora needs an internet connection; there is no offline mode. You need an account, and you must be 16 or older to make one.

Free, with no ads, no in-app purchases and no subscriptions. No advertising, analytics or attribution SDKs are built into the app.

Rora is operated by Joshua Nyamori.
```

#### Where each claim comes from

| Claim | Evidence |
| --- | --- |
| "A Verse is a community, like a Discord server or a subreddit…" | Verbatim product copy, `rora-frontend/src/main/tutorial/tutorialStory.js:119`. One named comparison, by the deliberate house rule in that file's header. |
| Gallery wall / reading room / chat rooms | `tutorialStory.js:134` |
| Three kinds of Verse open in the app | `rora-frontend/src/main/contracts/installedClient.js:27-31` — the bundled build declares exactly `editorial_journal`, `gallery_showcase`, `chat_community` |
| Reader layout names | `blocks/features/reader/presentation/readerLayoutCatalog.js:38,54,70` |
| Showcase layout names | `blocks/features/showcase/presentation/showcaseLayoutCatalog.js:17,33,49` |
| Channel Hub layout names | `blocks/features/channel-hub/presentation/channelHubLayoutCatalog.js:33,41,47` |
| Composers live inside the Verse | `blocks/features/reader/ReaderComposer.jsx` mounted from `reader/roots/*Root.jsx`; `showcase/ShowcaseComposer.jsx` from `showcase/presentation/ShowcaseLayoutParts.jsx:365`; `channel-hub/switchboard/SwitchboardComposerFrame.jsx` from the Channel Hub layout roots. Phase 4's capability table lists every one of them as a native file-input consumer. |
| "medium and statement" in a Showcase | `main/sections/FeedSection.jsx:2637-2651` renders title, medium, year, series, statement and credits for a `showcase_wall` work |
| Subaccount per Verse | `tutorialStory.js:202`; per-subaccount profile and content fetches at `main/sections/OverviewSection.jsx:2385,2408` |
| Feed collects joined Verses, grouped by Verse | `main/sections/FeedSection.jsx:1380-1410` (`GET /rora/main/feed/joined-verses`); grouping in `main/feed/joinedVerseBundles.js:86-141`; bundle header with "Open Verse" at `FeedSection.jsx:2434-2452` |
| Like, comment, reply, save, share, report on a feed post | `FeedSection.jsx:1022-1086`, comment list at `:1089-1221` |
| Messages: attachments, GIFs, replies | `main/messages/components/MessageComposer.jsx:87-105`; GIF picker `components/GifPickerModal.jsx`, `lib/gifProviderClient.js` |
| Voice and video calls from a thread | `MessagesSection.jsx:3392-3423`; `main/messages/vc/` |
| Look Into | `tutorialStory.js:272`; `GET /rora/main/messages/look-into`, `MessagesSection.jsx:791` |
| Library, invite-only Verses | `tutorialStory.js:166,172` |
| Report reasons and subjects | `main/moderation/reportCatalog.js:18-26` (7 subject types) and `:28-92` (13 reasons); backend mirror `backend-logic/moderationArch/shared/contracts.js:47-70` |
| Blocking ends the friendship and hides both parties | `main/moderation/BlockUserModal.jsx:10-23`, the shipped consequence copy; `backend-logic/roraArch/services/blockService.js:95-109` |
| Profile / DM / friend-request policies | `main/settings/settingsRegistry.js:82-130` |
| "Accounts under 18 start with restricted audiences" | `settingsRegistry.js:80`, the shipped section description, quoted almost exactly. **"Start with" is the precise phrase** — `backend-logic/roraArch/contracts/agePrivacyDefaults.js:7-17` sets defaults at construction, not runtime locks, and a 16-year-old can widen them afterwards. Do not upgrade this to "enforced". |
| 16 minimum | `shared/auth/birthdayPolicy.js:2` (`MINIMUM_AGE = 16`) |
| 30-day deletion window | `backend-logic/roraArch/contracts/accountDeletion.js:9` (`DELETION_HOLD_DAYS = 30`); `main/settings/components/SettingsDangerZone.jsx:399`; `pages/DeleteAccount.jsx` |
| Update-required behaviour | `rora-frontend/src/verses/VerseUpdateRequired.jsx` |
| No ads / IAP / analytics SDK | [Part IV](#part-iv--data-sdks-and-store-disclosures) §2; [Part V](#part-v--store-readiness-requirements-evidence-and-owner-decisions) §4 — no payment code of any kind |
| Operator name | `rora-frontend/src/pages/Contact.jsx` |

#### Claims deliberately left out

- **Posting to Main.** See §1. The composer is complete and unmounted; naming
  its limits (280 characters, six files, 8 MiB each) in a listing would describe
  a screen nobody can reach.
- **Describe-first Verse creation.** It is the only mounted creation flow
  (`pages/VerseGenerateFlow.jsx:19-20`) and its own UI tells the user the
  description goes to OpenAI (`VerseGenerateFlow.jsx:598`). The in-effect
  Privacy Policy does not disclose that processing — readiness D-4. **The app
  says it and the policy does not**, which is the worst version of that
  mismatch. Both descriptions therefore say what a Verse is and never how one is
  made. Close D-4 before adding a creation line. It is also slow — staged
  progress up to 18 s, with a 180-second timeout (`:98-121`) — so "instant"
  would be wrong even after D-4 closes.
- **Verse recommendations.** `settingsRegistry.js:533-553` exposes the toggles;
  the Discovery Loop ranker is deliberately off with empty telemetry behind it.
- **Notifications.** Implemented end to end; no APNs key and no Firebase project
  exist.
- **"Instant" or "realtime" messaging.** Flag-gated, see §1.
- **Performance, reliability, "smooth", "fast".** No device has run this app.
- **Any security adjective.** There is no end-to-end encryption, so no
  "private", "secure" or "encrypted" appears.
- **"Download your data".** There is no in-app export control anywhere in
  Settings; access and portability are an email request route only
  (`pages/Contact.jsx`, the privacy-requests section).

---

### 4. Keywords and category

#### Apple keywords (max 100 characters)

Comma-separated, no spaces after commas. Do not repeat the app name, the
subtitle or the category name — Apple already indexes those.

| # | String | Chars |
| --- | --- | --- |
| A | `community,communities,forum,rooms,chat,groups,friends,journal,gallery,portfolio,writing,profile` | 95 |
| B | `communities,forum,rooms,chat,groups,friends,journal,gallery,portfolio,writing,profiles,invite` | 93 |

A is recommended. Note what is absent and why: no "private", "secure",
"encrypted" (unsupportable), no "AI" (§3), no competitor names (Apple removes
them and it is a rejection risk under 5.2.1).

#### Apple category

**Primary: Social Networking.** It is what the app is — accounts, profiles,
friends, messages, communities. A secondary category is optional; leave it empty
rather than choosing one that opens a second policy surface.

Consequences, all of which apply regardless:

- §1.2 user-generated content: filtering, reporting, blocking, published
  contact. Reporting, blocking and the published contact exist. **Filtering does
  not** — readiness D-2. This is the single most likely rejection.
- §4.8 Login Services: Google and Discord are live third-party logins, so the
  equivalent-option requirement is engaged and Apple's own route is inert (A9).
- Age rating: the social-media questions became required in September 2026, and
  the 16+ EULA minimum makes *Override to Higher Age Rating* mandatory (A10).
- **Do not select the Kids Category** (A14): it is offered only at 4+/9+ and
  cannot be undone after approval.

#### Play category

**Application type: Applications. Category: Social.**

Declaring Social triggers Google Play's **Child Safety Standards (CSAE)
policy**, and this is the part worth stating plainly: that policy applies to
every app in the Social category and says in terms that *"the presence or
absence of child users in your app is irrelevant to this policy"* (quoted in
`rora-frontend/src/pages/ChildSafety.jsx`, checked against Google's policy on
September 23, 2026). It requires all five of:

1. Published standards that explicitly prohibit child sexual abuse and
   exploitation — **exists**, `/child-safety`, covering drawn, edited and
   computer-generated imagery, grooming, sextortion and trafficking
   (`ChildSafety.jsx:43-48`).
2. An in-app mechanism for users to raise it — **exists**. `csam` is one of the
   thirteen platform report reasons and one of three hard-policy codes (`csam`,
   `credible_threat`, `illegal_content`) that quarantine immediately, without
   waiting for a report threshold
   (`backend-logic/moderationArch/shared/contracts.js:66-70`,
   `moderationArch/moderation/reportingService.js:95-113`).
3. A process for acting on CSAM — stated on the page.
4. A process for reporting confirmed CSAM to NCMEC or the regional authority —
   **owner action, not established.**
5. A designated child safety point of contact — **owner action, and the page
   deliberately names nobody**, because naming a contact is a public commitment
   about a real person.

Two footnotes before this is declared:

- Choosing "Communication" instead to avoid the policy would be a
  misdeclaration of what the app is, and `/child-safety` exists either way.
  Declare Social and close items 4 and 5.
- **The in-Verse report sheet is a weaker second system.**
  `blocks/features/actionSheetBlock.jsx:1459-1510` posts to
  `/verses/:id/moderation/reports`, reaches that Verse's moderators rather than
  the platform queue, offers eight reasons — **none of which is CSAM, self-harm
  or illegal content** — and degrades to "Reporting backend is not available in
  this environment yet" when its table is missing
  (`backend-logic/verseArch/services/verseModerationService.js:907`). The
  platform report modal is the one that satisfies requirement 2. If a reviewer
  finds the Verse sheet first, the child-safety answer looks absent. Worth
  closing; at minimum, worth knowing.

Play's separate **content rating questionnaire** (IARC) is a different form from
Apple's age rating and must be answered on its own terms. Both are blocked
behind the same product question: readiness D-3 cannot be answered honestly
until D-2 is resolved.

---

### 5. Initial release notes

#### Apple — "What's New in This Version" (version 1.0)

```
First release.

Rora on your phone: the Verses you are in, the people in them, and one place that holds all of it.

- Verse Hub, Feed, Messages, Overview and Profile, laid out for a phone.
- Reader, Showcase and Channel Hub Verses open in the app.
- Like, comment, reply, save and share; report, block and restrict from where you are.
- Direct messages and groups, with attachments, GIFs and calls.
- Sign in with your email, or with Google or Discord.

Tell us what breaks: rora-contact@rorasocial.com
```

#### Play — "What's new" (422 characters; the field allows 500 per language)

```
First release of Rora for Android.

- Verse Hub, Feed, Messages, Overview and Profile, laid out for a phone.
- Reader, Showcase and Channel Hub Verses open in the app.
- Like, comment, reply, save and share; report, block and restrict from where you are.
- Direct messages and groups, with attachments, GIFs and calls.
- Sign in with your email, or with Google or Discord.

Tell us what breaks: rora-contact@rorasocial.com
```

Both name Google and Discord and **not Apple**, because `appleStorageReady()`
probes for the column `oauth_identities.provider_refresh_token_enc`, the
migration `TRACK_B_2026-09-22_apple_revocation_token.sql` is unapplied, and
`/rora/main/auth/providers` therefore answers `apple: false`
(`backend-logic/roraArch/contracts/appleReadiness.js:28-78`,
`roraArch/mainController.js:962-978`). The client is double-gated on top of
that: `VITE_AUTH_APPLE_ENABLED` defaults to false
(`main/utils/authProviders.js:30`) and `DEFAULT_LIVE` withholds the Apple button
until the server explicitly says available
(`main/contracts/authProviderVisibility.js:18,33-41`). If A9 is closed before
submission, add Apple to both — and not before.

---

### 6. URL fields

Every route below exists in this repository and is registered in
`rora-frontend/src/main.jsx`. **The domain is an owner decision.** No production
host has been selected, and this document names none rather than inventing one.
Write the chosen origin in front of each path.

| Store field | Route | Registered at | Public? | Notes |
| --- | --- | --- | --- | --- |
| Support URL (Apple) / Support email or website (Play) | `/contact` | `main.jsx:87` | yes, signed out | `pages/Contact.jsx`. Publishes the operator's name and `rora-contact@rorasocial.com`, plus intimate-image removal, privacy and birthday requests, account-eligibility reports and copyright routes. **It states no response timetable** — see below. |
| Marketing URL (Apple, optional) / Website (Play) | owner's choice | — | — | The `rora-landing` project exists in this repo but is a separate deployment. Do not point this at an app route. |
| Privacy Policy URL (required by both) | `/privacy` | `main.jsx:86` | yes | Serves the in-effect policy. **Readiness D-4: the in-effect text does not mention the third-party model provider that the Verse creation screen itself names.** Both stores require the published policy to match behaviour. |
| Terms of Service / EULA | `/terms` | `main.jsx:85` | yes | Apple's standard EULA is not used; Rora has its own. Acceptance is a hard gate — `requireAuth` answers 403 `legal_acceptance_required` until both current documents are accepted. |
| Account deletion URL (Play Data safety; Apple has no field, but reviewers look) | `/delete-account` | `main.jsx:92` | yes, gate-exempt (`Auth.jsx:384-389`) | `pages/DeleteAccount.jsx`. Loads signed out, names Joshua Nyamori and Rora, gives the in-app route and an email route for someone who cannot sign in, and never sends the reader back into the app. Deliberately performs no deletion itself. |
| Child safety standards URL (Play, required for Social) | `/child-safety` | `main.jsx:93` | yes, gate-exempt | `pages/ChildSafety.jsx`. Prohibits CSAE without exception, names the in-app report route, states the removal and NCMEC-reporting position, links `report.cybertip.org`, names Rora and the operator. **Names no contact** — that is Play Console's field, and the owner's decision. |
| Appeals (not a store field; reviewers ask) | `/appeal` | `main.jsx:99` | yes | Worth quoting in reviewer notes. |

Two gaps worth closing while the domain is being decided:

- **Settings links only `/terms` and `/privacy`** (`SettingsPage.jsx:1057-1088`).
  Neither `/delete-account` nor `/child-safety` is reachable from the app's Legal
  section. Google's deletion policy is satisfied by the public page, but a
  reviewer following "prominent" will look in the app first.
- **`/child-safety` says a user can report "a post, comment, message, profile or
  Verse"** (`ChildSafety.jsx:60`), and `verse_profile` is in the report
  vocabulary (`reportCatalog.js:24`) with **no UI anywhere that submits it**.
  Either wire the control or amend the sentence; a published standard that
  overstates its own mechanism is worse than one that understates it.

**On the support SLA.** Apple's App Review rejection template is widely quoted
as demanding action on reported content within 24 hours, but that sentence is
**not in the published guidelines** (readiness A8). `/contact` currently says the
operator "personally checks this inbox regularly, without a fixed response
timetable" and that Rora "is not an emergency response service and does not
provide round-the-clock support". Treat the 24-hour expectation as real anyway,
but **do not publish a commitment the operator cannot meet**: choose a window
that is honestly achievable, put it in the Terms, and match it on `/contact`.
This draft invents no number.

---

### 7. Reviewer notes

Paste into App Store Connect's *Notes* and Play Console's *App access* /
*Instructions*. Written to be readable by someone who has never seen Rora and
has fifteen minutes.

```
WHAT RORA IS
Rora is a social app built around "Verses". A Verse is a community — like a
Discord server or a subreddit — with its own layout. Three kinds open in this
build: Reader (writing), Showcase (images) and Channel Hub (chat rooms).

TWO THINGS THAT LOOK LIKE BUGS AND ARE NOT
1. There is no "new post" button on the home screens. Writing and posting happen
   INSIDE a Verse: open a Verse from the Verse Hub and use that Verse's own
   composer. The Feed, Profile and Overview screens read and react; they do not
   compose.
2. Three of the built-in Verse templates (Anime, Tech, Car) show "Coming soon"
   and will not open. That is deliberate — they are unfinished and are gated off
   rather than shipped half-built. The Aesthetics template and every
   member-created Verse open normally.
A Verse built on a layout this app version does not ship shows an honest "needs
a newer version" screen with a link to the web. That is also correct behaviour.

ACCOUNT REQUIRED
Everything except the legal pages needs an account. Demo credentials are in the
App access / Sign-in fields.

CREATING AN ACCOUNT, IF YOU PREFER TO
Registration asks for a birthday FIRST, before anything else and before any
provider round-trip. The minimum age is 16, it is enforced on the server, and a
birthday under 16 refuses the signup and is remembered for that session — this
is deliberate. Use a birthday that makes the account at least 16 years old.
After the birthday, choose email or a provider, then pick a username and accept
the Terms and Privacy Policy. Acceptance is a hard gate: the API returns 403
until both are accepted.

SIGNING IN
Email and password, Google, or Discord. Sign in with Apple is NOT offered in
this build; the server reports it as unavailable and the button does not render.
It is not hidden behind a setting you can turn on.

WHERE THINGS ARE
A brand-new account lands on the Verse Hub and is offered a one-minute tour; you
can skip it. The bottom dock has five destinations: Feed, Messages, Verse Hub
(the star), Overview and Profile. The top bar has search (people and Verses),
the inbox, and — on a phone — a three-dot menu holding Settings, Verse Settings,
the tour, feedback, bug report and log out.

REPORTING CONTENT OR A PERSON
- A post, a comment or a reply: open its menu on the item and choose Report.
  Pick one of thirteen reasons and submit. Report is hidden on your own content.
- A person: open their profile, open the action menu, choose Report. It is also
  in a direct-message thread's conversation menu.
- A single message: open that message's row menu inside the thread.
Reports are filed against a typed subject (user, post, comment, direct message,
Verse chat message) with a reason code. Child sexual abuse material, credible
threats and illegal content are acted on immediately rather than waiting for a
report threshold. You are not told who handled it, and the person reported is
not told who reported them.
Verses also have their own report sheet, which reaches that Verse's own
moderators. It is a separate, narrower queue; the report menus above are the
platform one.

BLOCKING AND RESTRICTING
Profile action menu > Block, or > Restrict. The dialog states the consequences
before you confirm. Blocking stops direct messages in both directions (enforced
in the database, not only in the interface), ends the friendship, and removes
you from each other's search, friend lists and member lists. Restricting is
one-sided and silent: their messages still arrive, nothing rings, and the
conversation sinks to the bottom of the list marked Restricted.
To UNBLOCK: the list of blocked accounts is under Verse Settings > Blocked
Users, not under Settings. You can also lift it by reopening Block on that
person and confirming.

DELETING THE ACCOUNT, IN THE APP
Settings > Account Lifecycle > Delete my account. Rora reauthenticates first:
with the account password, or — for an account that signs in only with Google or
Discord and never set a password — with a code emailed to it. The account then
enters a 30-day recovery window: content is hidden, owned Verses are closed and
other sessions are revoked. Signing in does not cancel it; a full-screen
"Restore my account" gate appears and only that button cancels it. Deactivation
is a separate, clearly labelled control and is not offered as a substitute for
deletion.
There is also a public page at [DOMAIN]/delete-account that loads signed out and
explains both routes, including one for someone who can no longer sign in.

PERMISSIONS, AND WHEN THEY ARE ASKED FOR
- Notifications: only from the explicit control in Settings. Never at launch. If
  the OS has already denied it, Rora does not re-prompt; it offers to open
  device settings.
- Camera: only when you tap Take photo in the attachment sheet, or turn video on
  in a call.
- Microphone: only when joining a call. Video is off by default.
- Photos and files: the app never calls the photo library API. Attaching uses
  the system picker, which grants access per selection. The iOS usage strings
  are declared conservatively, because the share-sheet "Save image" path can
  write one.
- Nothing else. No location, no contacts, no calendar, no storage permission.

WHAT THIS BUILD DOES NOT DO
- No offline mode. Without a connection, a cold start shows a retry screen.
- No background calling and no system call UI. Calls are foreground only.
- No purchases of any kind. There is no payment code in the app.
- No advertising, analytics or attribution SDK.
- No in-app data export. Access and portability requests go to the contact
  address.
- No content filter and no sensitivity marking. Moderation is reactive:
  report, review, remove.

CONTACT
rora-contact@rorasocial.com — Joshua Nyamori, the operator.
Appeals: [DOMAIN]/appeal.
```

Notes for the owner, **not** for the reviewer:

- The last "what this build does not do" bullet is a real §1.2 / UGC-policy
  exposure (readiness D-2) and a reviewer may act on it. It is stated anyway,
  because a reviewer who finds it after being told otherwise is a worse outcome
  than one who was told.
- Replace `[DOMAIN]` in both places once §6 is decided.
- Do **not** add a line claiming blocks stop group messages. The database
  trigger that enforces the block on `main_messages` fires only for threads with
  two or fewer seats
  (`backend-logic/scripts/sql/2026-09-14_main_message_block_guard.sql:14-15,33`);
  groups are exempt by design.
- Deactivation has no emailed-code path (`SettingsDangerZone.jsx:200`), so an
  OAuth-only account can delete but apparently cannot deactivate. Not a store
  blocker — deletion is what the stores require — but a real defect, and a
  reviewer who tries it will find it.

---

### 8. Screenshot and preview capture plan

#### The capture rule, first

**Every screenshot currently in this repository is preparatory only.** The
existing harness
(`rora-frontend/tests/visual/aesthetic-phone-phase8a-screenshots.spec.ts`)
drives headless Chromium at CSS viewports of 360×740, 390×844 and 430×932
against **mocked API responses** (`mockAuthenticatedApi`). Those are neither
device pixels nor real data: Apple's smallest accepted iPhone size in the
current tier is 1242×2688, Play's portrait minimum is 1080×1920, and a mocked
feed is not the product. They are useful for framing and layout review, and for
nothing else.

Final store screenshots must be captured from the **actual installed app** — the
signed build, on a real device or the platform simulator that produces correct
device-pixel output — against the reviewer fixture from §9. No compositing a
browser capture into a device frame, no upscaling, no mocked data behind a real
frame.

#### Sizes the stores require

Read from the official pages on September 23, 2026; re-check before capture.

| Store | Requirement | Sizes |
| --- | --- | --- |
| Apple iPhone | At least one iPhone set; 1–10 per size; JPEG or PNG, **no alpha channel** | 6.9": 1320×2868, 1290×2796 or 1260×2736. 6.5": 1284×2778 or 1242×2688. Capture at **6.9" 1320×2868 portrait**; Apple scales down for the smaller tiers. |
| Apple iPad | **Required if the app runs on iPad** | 13": 2064×2752 or 2048×2732 portrait. |
| Apple app previews (optional) | 15–30 s, up to 3 per resolution, ≤500 MB, H.264, ≤30 fps | iPhone 6.9"/6.5" accept 886×1920 portrait. iPad 13" accepts 1200×1600. |
| Play phone | Minimum 2 across all device types, **maximum 8 per device type**; at least 4 recommended | Portrait 9:16, minimum 1080×1920; 320–3840 px on a side. |
| Play 7"/10" tablet | 4 each, if those form factors are listed | 9:16 or 16:9, 1080–7680 px. |
| Play feature graphic | Required | 1024×500, JPEG or 24-bit PNG, no alpha. |
| Play icon | Required | 512×512 32-bit PNG, ≤1024 KB. |
| Play preview video (optional) | YouTube URL, public or unlisted, ads disabled | Show the real app inside the first 10 seconds. |

**An iPad decision is owed before capture.** `TARGETED_DEVICE_FAMILY = "1,2"`
(`rora-frontend/ios/App/App.xcodeproj/project.pbxproj:321,343`) declares iPhone
**and** iPad, which makes iPad screenshots mandatory and puts the iPad layout in
front of a reviewer. Every mobile construction phase in this repo targeted the
phone. Either set the family to `"1"` and ship iPhone-only, or budget for iPad
capture and an iPad pass. Real cost either way; it is an owner decision.

Neither platform locks orientation — the Android manifest sets no
`screenOrientation`, and the iOS plist allows portrait and both landscapes — so
whatever is captured portrait must also not be broken when a reviewer rotates
the device.

#### The shots

Ordered so the first three carry the pitch on their own, which is all most
people see. Each names the route and what must be true in the fixture for the
shot to be honest.

| # | Shot | Route | Fixture requirement | Play too? |
| --- | --- | --- | --- | --- |
| 1 | **Verse Hub** — the Verses this account is in, the star anchor, the Library entry | `/main/verses` | At least four Verses across the three families, with real cover art. Also where a new account lands (`main/components/MainFrontDoor.jsx`). **Frame out the "Coming soon" built-ins** (Anime, Tech, Car). | yes |
| 2 | **Inside a Reader Verse** — a work open, the Verse's own typography visible | `/verse/<reader-slug>` | The staging fixture's Reader Verse with twelve finished works, headings and long text (`device-evidence.md`). Shows a layout from `readerLayoutCatalog`. | yes |
| 3 | **Inside a Showcase Verse** — a work plate with its title, medium and statement | `/verse/<showcase-slug>` | A Showcase Verse with enough works to fill a rail or a promenade. **Must not be the Reader fixture re-skinned.** | yes |
| 4 | **Inside a Channel Hub Verse** — floor and channel, a conversation in progress | `/verse/<hub-slug>` | Several channels and real messages between synthetic accounts. | yes |
| 5 | **Feed** — posts from several joined Verses in one stream, with the per-Verse bundle header | `/main/feed` | Text and media posts from more than one Verse, so the "arrives by itself" claim is visibly true. | yes |
| 6 | **Overview** — one card per subaccount, side by side | `/main/overview` | The same account holding *distinguishable* subaccounts — different names and pictures per Verse. This shot carries the second half of the pitch and is worthless if they all look the same. | yes |
| 7 | **Messages** — a direct-message thread with a reply and an attachment | `/main/messages` | A two-account conversation. Capture the thread, not the empty list. The call buttons are in this header, so the shot also evidences calls. | yes |
| 8 | **Profile** — subaccounts, Verses, published works | `/profile/<username>` | A profile with a banner, an avatar and the Verse library tab populated. | yes |
| 9 | **Safety** — the report sheet open over a synthetic post, reasons visible | report modal from a post menu | Makes the safety claim visible. **Capture it over synthetic content only, never over anything resembling a real person.** | Apple; swap in for Play if a slot frees |
| 10 | **Inbox** — friend requests and Verse invites with their Accept / Decline actions | inbox overlay from the top bar | A handful of unread events across the filters. | Apple only |

For Play, use 1–8 (the maximum per device type). For Apple, use 1–10.

**No shot of the Verse creation flow**, for the D-4 reason in §3: its own screen
names a third-party model provider the in-effect Privacy Policy does not.
**No shot of a Main composer**, because there is not one to open (§1).

**Captions, if any, must not add claims.** A caption saying "private and secure"
or "AI-built communities" makes the screenshot a false claim even when the
pixels are honest. Keep captions to the nouns in §3.

#### Preview video

Optional on both stores and **not recommended for the first release**. A 15–30
second preview has to come from the real app on a real device, and no device
footage exists. Submit without one; add it after Phase 8 produces the recordings
`device-evidence.md` already asks for.

---

### 9. Reviewer-access plan

#### The standing rule

**No auth bypass, no reviewer-only mode, no hidden build flag, and none should
ever be created.** A review-only code path is grounds for removal on both
stores, and readiness D-3 already records the related rule: no reviewer-only
behaviour and no content switch after approval. A reviewer gets an ordinary
account and sees exactly what a member sees.

#### What Phase 7 does and does not provide

**Provides:** the plan below, and the local synthetic fixture it is modelled on.
Three ordinary adult accounts (`b2_owner`, `b2_member`, `b2_outsider`) exist in
the isolated staging stack with independently generated passwords held at mode
0600 under `docs/mobile/staging/.local/accounts.json`
(`docs/mobile/staging/README.md`). Those are **local engineering fixtures on a
loopback-only Docker stack**, explicitly not a store reviewer demo, and their
credentials never leave that file.

**Does not provide:** production demo accounts or credentials. Minting accounts
on the production database, seeding their content, and handing their passwords
to Apple and Google is **Phase 8**, and the credentials travel through a private
channel the owner controls — App Store Connect's sign-in fields and Play
Console's App access page, never this repository, never a report, never a commit
message.

#### The accounts to mint in Phase 8

Three, all ordinary and **non-privileged** — no staff role, no admin-portal
access, no moderation permission:

| Account | Purpose | Must be able to |
| --- | --- | --- |
| `review-a` | The reviewer's own account | Enter a Reader, a Showcase and a Channel Hub Verse; own one Verse so the owner surfaces are reachable; have published something in each; message `review-b`; hold a *visibly different* subaccount in at least two Verses, so Overview means something |
| `review-b` | The counterpart | Hold an existing conversation with `review-a` containing a reply and an image attachment; be reportable and blockable without that affecting anything real |
| `review-c` | The outsider, and the disposable one | Be a non-member of the private material, so a reviewer probing a boundary sees a correct refusal rather than a leak; and be the account the notes nominate as safe to delete |

Each needs a birthday that makes it comfortably over 16 (the server rejects
anything under — `shared/auth/birthdayPolicy.js:2`, re-checked on every
authenticated request at `backend-logic/middlewares/requireAuth.js:102-103`),
and each must have accepted the current Terms and Privacy Policy before the
credentials are handed over, or the reviewer meets the 403 acceptance gate on
the first request.

Content must be synthetic throughout. `device-evidence.md` is explicit: "do not
use real private data". No founding-community activity, no real member's posts,
no borrowed images.

#### The route a reviewer takes

1. **Launch.** A cold start resolves the session. Signed out, it lands on
   sign-in with a `next` parameter.
2. **Sign in** with `review-a`'s email and password at `/login`. Google and
   Discord are visible; Apple is not, and the notes say so.
3. **Front door.** `/app` sends a first-time account to the Verse Hub with the
   tour offered, and everyone else to their own profile
   (`main/components/MainFrontDoor.jsx`). Decide before minting whether the tour
   should already have been answered: unanswered is a good first impression and
   an extra step.
4. **Five destinations** from the dock: `/main/feed`, `/main/messages`,
   `/main/verses`, `/main/overview`, `/profile/review-a`.
5. **Enter one Verse of each family** from the hub, so the reviewer sees that
   the layouts genuinely differ — and **compose in one of them**, because that
   is where composing lives and the reviewer has been told so.
6. **Permissions, on demand only.** Attach a photo in a message to see the
   system picker (no permission prompt — it grants per selection). Tap Take
   photo for the camera prompt. Join a call for the microphone prompt. Enable
   phone notifications in Settings for that prompt. Nothing prompts at launch.
7. **Report** a post from its menu and a person from their profile menu; the
   reason list appears; submit. Reporting `review-b`'s synthetic content costs
   nothing. A repeat report returns 409 and the app treats it as success — that
   is deliberate (`main/moderation/ReportUserModal.jsx:86-88`).
8. **Block** `review-b` from the profile menu; the consequence dialog appears
   before confirming. Unblock from **Verse Settings > Blocked Users**, or by
   reopening Block on that person.
9. **Delete** — `review-c` exists partly for this: let the reviewer run
   Settings > Account Lifecycle > Delete my account on an account nobody needs
   back, so reauthentication, the 30-day window and the Restore gate are all
   observable. Say in the notes which account is safe to delete.

#### The one honest warning the notes must carry

Deletion **cannot complete unattended** (readiness D-1):
`accountCleanupService.js:19-30` refuses to purge until a completed copy
inventory is recorded, and `assert_admin_erasure_ready_v1` requires a staff note
and an audit review. After day 30 the account stays hidden and the sweep
retries. Apple accepts asynchronous deletion *when the timeline is stated and
completion is confirmed* — so whatever window the owner publishes must be one
the manual step can actually meet. Resolve D-1 before the reviewer notes, the
Terms or `/delete-account` quote a number.

---

### 10. Beta and submission prerequisites

#### Apple — TestFlight

| Prerequisite | State |
| --- | --- |
| Apple Developer Program membership | owner |
| Mac or hosted Mac with Xcode 26+ | **not available.** Readiness A1; no iOS source has ever been compiled. |
| App ID, signing identity, provisioning profile | owner |
| Push capability + APNs key, if notifications ship in 1.0 | owner; `links-and-push.md` |
| Associated Domains, for HTTPS links | owner; needs a real Team ID and a host serving the association file |
| Internal TestFlight (up to 100 testers on the team) | No beta review required; the fastest route to first device evidence |
| External TestFlight (up to 10,000) | Requires Beta App Review, and Beta App Review applies the App Review Guidelines — so D-2, A9 and A10 are in play *before* external testing, not only at submission |

Useful sequencing: internal TestFlight first, because it needs no review and
produces the device evidence `device-evidence.md` is waiting for. Treat external
TestFlight as a review event, not a testing convenience.

#### Google Play — closed testing

This is the schedule-setting item.

Google requires, for a **personal** developer account created after 2023-11-13,
a closed test with **at least 12 testers who have opted in and remained opted in
continuously for 14 days**, before production access is granted
(`support.google.com/googleplay/android-developer/answer/14151465`; readiness
G9). Two things about that rule are worth stating exactly:

- **Continuous.** A tester who opts out and back in restarts the clock. Twelve
  testers must be *simultaneously* opted in across the whole fourteen days.
- **No published Google page affirmatively exempts organization accounts.** The
  exemption is widely repeated and is not written down anywhere Google
  publishes. An organization account is also not a shortcut: it needs a D-U-N-S
  number, which has its own lead time. **The owner must decide the account type
  first**, and should not assume the requirement disappears.

Other Play prerequisites, all owner actions:

| Prerequisite | State |
| --- | --- |
| Play Console developer account and identity verification | owner; the account type decides G9 |
| Upload key, RSA 2048+, valid past 2033-10-22 | **does not exist by design.** The release build produces a genuinely unsigned artifact, and `RORA_REQUIRE_SIGNING=1` makes that a build failure (G7). |
| All three signing fingerprints registered, after Play App Signing | `associations.mjs` now takes a list (G8). Registering only one is the failure that looks like a routing bug: App Links stop verifying on whichever devices got the other signature. |
| Data safety form | drafted, [Part IV](#part-iv--data-sdks-and-store-disclosures) §5 — **plus the Giphy correction in §1 of this document** |
| Content rating (IARC) questionnaire | owner; blocked behind D-3/D-2 |
| Child Safety Standards declaration + named contact | **blocking**, G5 |
| Account deletion URL | `/delete-account` exists; needs a domain |
| App Links host serving `assetlinks.json` | owner; the build defaults to the reserved `mobile-trial.invalid` |
| The mobile migrations, applied in order | `TRACK_B_2026-09-23_push_delivery.sql` → `TRACK_B_2026-09-23_dm_notification_recovery.sql` → `TRACK_B_2026-09-23_push_fair_recovery.sql`; the third contains `CREATE INDEX CONCURRENTLY` and cannot run inside a transaction (`deferred-evidence.md`) |

#### What this means for timing

The earliest possible Play submission is **14 continuous days of closed testing
with 12 testers, plus review time, counted from the day the twelfth tester opts
in** — and that day cannot arrive until the upload key exists, the artifact is
signed, the Firebase and association hosts are real, and a build has been
uploaded. Apple's path is gated on a Mac that does not exist yet.

**No submission date is given here, and none should be quoted from this
document.** The two blocking owner actions — a named child safety contact, and
an account-type decision — have no engineering estimate, and every date
downstream of them would be fiction.

---

### Owner checklist, in the order the work unblocks

1. Decide the production domain (§6). Everything with a URL waits on it.
2. Decide the Play account type — personal or organization (§10, G9). It sets
   the calendar.
3. Name the child safety point of contact and establish the NCMEC reporting
   process (G5). Blocking for Play.
4. Resolve D-2 (content marking) — it decides D-3, both age ratings, and the
   most likely Apple rejection.
5. Resolve D-4 (the policy's silence on the model provider) before any listing
   copy mentions how a Verse is made. The app's own screen already names it.
6. Resolve D-1 (unattended deletion) before publishing a deletion timeline.
7. Decide what to do about the unmounted Main composer (§1): ship as is and
   describe the app honestly, as this draft does, or mount it and rewrite the
   copy. Do not submit copy that describes a screen nobody can open.
8. Choose the final bundle ID and display name; retire `com.rorasocial.trial`
   and "Rora Trial".
9. Decide iPad: ship it, or set `TARGETED_DEVICE_FAMILY = "1"` (§8).
10. Generate the upload key (G7) and register all three fingerprints (G8).
11. Add Giphy to the disclosure inventory, and correct the photo-library
    sentence (§1), before entering either privacy form.
12. Pick the listing strings from §2 and §3, edit them in the owner's own voice,
    and only then open App Store Connect and Play Console.

---

## Part VII — Phase 8 handoff: external validation, signing and submission

The
[implementation report](#part-i--implementation-report) records
exact provenance and verification. **This handoff is not authorization to run
Phase 8, merge, deploy, migrate production, enroll accounts, activate
providers, distribute a beta or publish an app.**

Phase 8 is **test — fix — retest**. It is not a ceremony that confirms current
source is already correct. A phone test that fails is a repair assignment with
a named owner, not a note in a register.

### 1. Starting point

| | |
| --- | --- |
| Branch | `track-b/p7-distribution-preparation` |
| Worktree | `/home/iamnaym0ri/projects/rora-p7-distribution-preparation` |
| Base (complete Phase 6 tip) | `242b412d3986ea47620728a8f251367d673abc7f` |
| Opening fix — fair push recovery | `8f8493aa` |
| Release preparation and store controls | `b0ba1d13` |
| Documentation | the commit that carries this file |
| Final complete SHA | stated in Phase 7's closing message; a commit cannot contain its own hash |

Read first: [release manifest](#part-iii--release-manifest-and-deployment-contract) for what to apply and
in what order, [store readiness](#part-v--store-readiness-requirements-evidence-and-owner-decisions) for what each store
requires and which decisions are still open, [data and
disclosures](#part-iv--data-sdks-and-store-disclosures) for the forms, [listing and
review](#part-vi--store-listing-and-reviewer-access) for the listing and reviewer plan,
[recovery contract](#part-ii--push-recovery-coverage-and-limits) for what push recovery does and
does not promise, and the single [deferred register](../mobile/deferred-evidence.md) for
everything still owed. **Do not start a competing register.**

### 2. Setup order

Each step has a reason to be where it is. Reordering them produces a failure
that looks like something else.

1. **Owner decisions first.** App id, display name, version and build, launch
   regions, developer account type, and the choices in
   [store readiness](#part-v--store-readiness-requirements-evidence-and-owner-decisions) §3. Everything downstream binds
   these values into artifacts and registrations that are awkward to change
   afterwards, and a Play organization account needs a D-U-N-S number with its
   own lead time.
2. **Enrollment.** Apple Developer Program and Google Play Console. Record the
   Play account's creation date — the closed-testing rule depends on it.
3. **Migrations, then code.** Apply the three Track B files in order, then run
   `preflight:mobile` against the intended release database and require
   `phase7-recovery-v1`. The third file's concurrent index must not be wrapped
   in a transaction. Take a verified backup with a tested restore first.
4. **Shared review.** The `inbox_events` index and the account-deletion manifest
   entries need the schema owner. The Apple token migration needs both
   strategies. Neither has happened.
5. **Providers.** APNs key, Firebase project, `google-services.json`, FCM
   service account, following
   [phase5-push-configuration](../mobile/phase5-push-configuration.md) §6 in order.
   Nothing sends before its step 6.
6. **Signing.** Generate an RSA 2048+ upload key valid past 2033-10-22, kept
   out of Git. Export the four `RORA_ANDROID_*` variables and set
   `RORA_REQUIRE_SIGNING=1` so an unsigned artifact becomes a build failure.
   Collect **all three** Play App Signing fingerprints.
7. **Associations.** Run `associations.mjs` with the real team id, the three
   fingerprints and the real host; serve the two files; sign the entitlement.
   App Links cannot verify before this.
8. **Workers.** Schedule the dispatcher and the daily receipt cleanup, and keep
   the protected-data verifier keys available across the thirty-day receipt
   window.
9. **Then build, install, and start testing.**

### 3. Compilation and signing

| Task | Expected result | Owner |
| --- | --- | --- |
| iOS: resolve SPM, compile on Xcode 26+ with the iOS 26 SDK | Builds. **iOS has never been compiled** — source and plist syntax are all that has been checked. Expect real errors on the first attempt and treat them as repair work | Release builder |
| iOS: archive and read the aggregated privacy report | It names every required-reason API the compiled dependencies use. Phase 7 declared only `FileTimestamp`/`C617.1`, on the evidence of the shipped plugin sources. **If the report names another category, add it with the reason that matches the actual call — never paste an approved code to clear a warning** | Release builder |
| iOS: verify the Capacitor pod's privacy manifest and signature | Capacitor and Cordova are on Apple's mandatory list | Release builder |
| Android: `mobile:release` with signing configured | A signed AAB. Confirm `verifyArtifact.mjs` reports `signed`, that the applied identity matches the profile, and that all four native libraries stay 16 KB-aligned | Release builder |
| Android: upload to the internal track | Play's App Bundle Explorer confirms 16 KB compliance independently | Release lead |

### 4. The test matrix

Everything below is unverified on hardware. Each row states what "passed" means,
because "tested notifications" is not a result.

#### Accounts, deletion and providers

| Scenario | Passes when | Owner |
| --- | --- | --- |
| Sign-up with a birthday under 16 | Refused, in the browser and in the app, and the session-scoped hold behaves as documented | Astra |
| OAuth sign-up, all live providers | Birthday screening survives the provider round trip; a mismatched birthday hash is refused with `eligibility_changed` | Auth owner + Astra |
| Sign in with Apple, after the migration and registration | Appears only when the server says ready; linking, first sign-in with a private relay address, and an existing account all work | Auth owner |
| Delete a password account | Reauth required; content hidden; owned Verses closed; other sessions ended; push detached; Restore works inside 30 days; signing in does **not** cancel | Astra |
| Delete a provider-only account | The emailed-code path is offered instead of a password, and works | Astra |
| Apple revocation on deletion | A real linked account's token is revoked at purge; an unreachable provider **retries and erases nothing** | Auth owner |
| Purge completion end to end | The account is actually erased, and the published timeline is one the manual review step can meet. See store readiness D-1 | Account-lifecycle owner |
| Web deletion request | `/delete-account` loads signed out on the production domain; the email route reaches a monitored inbox; nobody is sent back to reinstall the app | Release lead |

#### Notifications, on two devices

| Scenario | Passes when | Owner |
| --- | --- | --- |
| Permission | Prompted only from the Settings control, never at launch; denial recovers through the OS settings screen | Astra |
| Registration and rotation | Initial attach; rotation after reinstall and after an OS restore; a second device on one account both receive | Astra |
| **Account A → B on one device** | A's queued notification never reaches B. This is the one that matters most | Astra |
| Offline logout | Airplane mode, sign out elsewhere, reconnect: nothing arrives after the bounded interval | Astra |
| Delivery states | Foreground, background and terminated receipt on both platforms; force-quit recorded as OS behaviour, not as a delivery guarantee | Astra |
| Tap replay | A duplicate tap across cold and warm start navigates exactly once; a tap while signed out survives login and 2FA; a tap for an expired, moderated or deleted notification shows one truthful state | Astra |
| Lock screen | The text carries no name, Verse or content. Confirm by looking at it | Astra |
| Provider failures | Against real providers: an unregistered token retires exactly one row; a rotated token survives a verdict about its predecessor; throttling honours `Retry-After`; a deliberately wrong key retires **nothing**; an ambiguous timeout leaves `outcome_uncertain` and collapses on retry. Phase 5 checked all of these against a fake transport only | Astra + push owner |
| **Fair recovery under real load** | Kill the dispatcher mid-batch during a burst and confirm the holes close within the documented window; confirm `exhausted` appears when the budget is genuinely exceeded and not otherwise. The Phase 7 proof is 260 synthetic rows against a fake provider | Astra + push owner |
| Android notification icon | `ic_stat_rora` reads as a recognisable silhouette in a real status bar at several densities and in dark mode. The existing evidence is an ASCII preview | Astra |

#### Media, calls, links and lifecycle

| Scenario | Passes when | Owner |
| --- | --- | --- |
| Private images and video in both WebViews | Credentialed CORS, correct type and length, 200/206/416/HEAD/If-Range, seek forward and back, bounded memory over a realistic duration | Astra + media owner |
| Revocation mid-playback | New byte requests deny before streaming; already-decoded bytes are not falsely promised revocable | Astra |
| Camera, pickers, export and share | Grant, deny, permanently deny, open Settings and return; limited photo access where the OS offers it; cancel and complete an OS share; the app-owned temp namespace clears after a restart | Astra |
| Cold and warm links | Post, Verse, profile, invite and preview links route once; malformed and API-host links refused; login, signup and 2FA preserve the destination; opening an invite never joins | Astra + domain owner |
| Process death while editing | Restore only the right account and target, with meaningful text, reply and caret; missing files require reselection; a corrupt or full store gives a notice and keeps the live draft | Astra |
| Uncertain send | Commit while losing the response, restart, and reconcile the original identity without a duplicate. Stop-waiting must never claim a rollback | Astra |
| Foreground calls | Deny or delay permission; leave, switch account or background before connection; all tracks stop, an obsolete completion cannot reopen a room, and foreground needs an explicit rejoin | Astra |
| Accessibility and keyboard | Every composer above the OS keyboard, safe areas, one-layer back, edge gestures, modal focus, VoiceOver and TalkBack, 125–150% text and reduced motion | Astra; visual fixes to Fable |
| Performance | Launch and resume, long feeds, memory, keyboard interaction — on devices. Bundle sizes and fake-SSE timings establish nothing about a phone | Astra + release lead |

#### Store-facing controls, on the real app

| Scenario | Passes when | Owner |
| --- | --- | --- |
| Report a post, a comment and a reply | The new actions appear for content the viewer did not write, the modal files against the right subject, and a repeat shows "already reported" rather than an error | Astra |
| Report a person, block, restrict | All three reachable from profile and DMs; a block severs both directions | Astra |
| Child safety reason | Escalates immediately rather than waiting on a threshold, and the operational side of that escalation actually exists | Moderation owner |
| `/child-safety` and `/delete-account` | Load on the production domain, signed out, on a phone | Release lead |

### 5. Beta and submission

Nothing here may start before the owner decisions and enrollment.

- **TestFlight.** Internal testing first; external testing needs Beta App
  Review. No tester is recruited by Phase 7.
- **Play closed testing.** 12 testers opted in **continuously** for 14 days for
  a personal account created after 2023-11-13, then up to 7 days' review of the
  production-access application. A tester who opts out and back in restarts
  their 14 days. **This sets the earliest possible submission date, and no date
  should be quoted that ignores it.**
- **Feedback is repair work.** A beta finding is fixed and retested, not filed.

Submission itself requires: the age-rating questionnaire including the
social-media questions that became required this month; the App Privacy and
Data safety forms from
[data and disclosures](#part-iv--data-sdks-and-store-disclosures); the child safety
certification with a named contact; the five URL fields; screenshots from the
real app; and the account holder's own attestations. **Phase 7 authorises none
of it.**

### 6. What Phase 8 must not do

- Do not weaken a gate to get a green result. `checkLegalRelease` reporting its
  four known activation issues is correct; `source_mismatch` is not.
- Do not use `--mode legal-preview` to get a build through. It bypasses the
  legal artifact check entirely.
- Do not create an auth bypass, a reviewer-only mode, or a post-review content
  switch. All three are grounds for removal.
- Do not paste an approved required-reason code to clear an Xcode warning.
- Do not register one signing fingerprint and assume the rest follow.
- Do not describe an asynchronous deletion timeline the manual review step
  cannot meet.
