# Mobile construction — Phase 7 final closure

September 23, 2026. Executor: Claude Opus 5. Branch `track-b/p7-final-closure`,
worktree `/home/iamnaym0ri/projects/rora-p7-final-closure`.

This closes the construction defects
[the Phase 7 report](mobile-construction-phase-07.md) left open, and the ones
found while closing them. It is an implementation pass, not a second reading of
the same list.

**The headline is not on that list.** On this branch — and on every Track B
branch since Phase 2 — account deletion could not complete for any account,
ever: not "needs a manual review" but a raised exception on every purge, for
everyone, including accounts that had never touched Sign in with Apple. It is
fixed and proved. §2.

**It is not in production.** The call that causes it arrived at `d95af5df`,
which is on the Track B line and has never reached `main`. This is a latent
defect that would have shipped the day Track B merged, not an outage running
now. Production deletion is blocked by a different defect, which Track A is
repairing — see §2.

Nothing here is merged, deployed, applied to a production database, published,
submitted or activated. No legal text, selection or activation flag changed.

## Provenance

| Anchor | SHA |
| --- | --- |
| Base — complete Phase 7 tip | `55c9114b2dc11fdaa20ba7d5fa8c8840967ffc70` |
| Complete Phase 6 tip (Phase 7's base) | `242b412d3986ea47620728a8f251367d673abc7f` |
| Main / Track A inspected | `405e57789b63910f9aa2a7d01c3b1775dcb2947d` |
| Pre-parallel comparison anchor | `f83748693d7decb0c9b7fdd2a02265e07e8b241f` |
| Final complete SHA | in the closing message, after the documentation and binding commits |

The base was resolved from the graph, not from the report's prose: `8f8493aa`
and `b0ba1d13` are implementation commits and neither is the tip. `55c9114b`
contains both and descends from `242b412d`. Main is still `405e5778`, the same
revision Phase 7 inspected, so the 22-path overlap analysis stands unchanged.

**The original checkout moved during this pass, and it matters.** It began on
`main` at `405e5778` and ended on `track-a/a4r-deletion-and-health` at
`7c1ff7be`, branched from that same revision, carrying an unapplied Track A
migration against `account_copy_reviews`. That is a live collision with D-1 and
it changed what this pass shipped — see §2. Re-checking the checkout at the end
rather than trusting the revision inspected at the start is what caught it.

Execution authority was `docs/parking.md` in the original checkout,
uncommitted. The committed `parking.md` at the repository root is an older
brief — the same trap Phase 6 and Phase 7 each recorded, and it is now three for
three.

The original checkout's dirty files were preserved untouched: `docs/parking*.md`,
the light-theme report and CSS, the appearance media mocks, and the untracked B1
recon report. Dependencies were installed only in this worktree. No service was
rebound; the `rora-b2-trial` container still mounts Phase 2 source and nothing
here cites it.

[Provenance](mobile-construction-phase-07-closure-evidence/provenance.json) ·
[changed paths](mobile-construction-phase-07-closure-evidence/changed-paths.txt) ·
[verification](mobile-construction-phase-07-closure-evidence/verification.json)

---

## 1. The Main composer: reachability, and two wrong proofs

**Fixed. The composer is mounted and reachable from every form factor.**

Phase 7 recorded D-8 as a product decision: mount it, or remove the dead control
and say posting happens inside a Verse. Source settles it, and the answer is
mount.

**Main posting was never retired.** `POST /rora/main/content/create` is mounted
at `mainController.js:1245` behind `requireAuth`, a rate limit, an upload
handler and a validation schema, backed by a complete 727-line
`mainContentService.js` with moderation hooks and audience contracts. The rest
of the surface is live and shipping: `ProfileSection.jsx` reads Main posts,
likes them, comments on them, edits those comments, deletes single posts and
batch-deletes them, and `MessagesSection` reads and likes them. **Users could
delete Main posts they had no way to create.** That is a severed entry point,
not a retired feature.

It was severed by `dabb08a5` "rora main realignment v1", which removed the
import, the render, the overlay tracking and the search-clearing effect from
`MainShell.jsx` and left `composerOpen` orphaned in `MainContext`. It also left
`.main-top-create-btn` fully styled in `main.css` — base rule, the ≤920px
label-hiding rule, and five per-section rules inside the coarse-pointer media
query — for a button that no longer existed. A stylesheet maintaining a control
nobody renders is what an accident looks like.

What changed, all in `MainShell.jsx`: the import, the two context values, the
render restored to its original position, `composerOpen` back in
`mobileOverlayActive`, the search-clearing effect, and the create button
restored to the top chrome where it used to be. **No new CSS** — the existing
rules already cover all three form factors: desktop shows icon and label, ≤920px
shows the icon, and tablet hides it in favour of the actions pill that was
already there.

### Two corrections to the evidence, which the brief asked for explicitly

**There were two dead controls, not one.** Phase 7 named
`OverviewSection.jsx:4413`. `VersePreviewPage.jsx:898` carries a second "Create
on Main" into the same void. Both sit in tablet action pills, which is why
neither was obvious — their sibling `setVerseSettingsOpen` *is* live and
rendered at `MainShell.jsx:2993`.

**The tree-shaking proof proved nothing.** Phase 7 offered "`draft:main-composer:1`
does not appear in `dist-mobile`" as evidence the composer was shaken out. That
key is built at runtime — `useDurableDraft.js:10` is
``const key = scope ? `draft:${scope}` : null`` — so the literal string cannot
appear in any bundle whether the composer is mounted or not. After mounting it
is *still* absent, and the composer is unambiguously in the bundle. The
conclusion was correct and the evidence for it was invalid, which is the same
category of error as the Phase 6 proof that entry criticises: a check that
cannot fail is not a check.

The honest check is the composer's own strings. Before this pass all three were
absent from `dist-mobile`; after it all three are present:
`What is happening in Main?`, `main-composer-media-placeholder`,
`main-composer-nav-btn`. "Create on Main" now appears three times — the restored
top-chrome button and the two tablet pills.

### The bounded walk of the other primary journeys

Traced for the same category of disconnect. **All live and reachable**: Verse
post creation (two paths — the `postCuration` overlay on desktop and tablet, the
full-screen composer route on phone), Channel Hub sending, Reader entries,
Showcase items, Main DMs, Verse creation, report and block, notification
settings, account deletion. No other dead control was found on a mounted
surface.

Dead code that is *not* a dead control — no button leads to it, so nothing is
broken by its presence — is recorded rather than removed, because removing it is
unrelated cleanup: `main/actions/postActions.js` (`createPost`, `sharePost`, a
second never-wired creation path), `MainTopBar.jsx` and the `searchActions.js` it
solely consumes, `MainNavigationDock.jsx`, `MainSearchResultOverlay.jsx`,
`MainSectionScaffold.jsx`, `FriendRequestModal.jsx`, `MessageView.jsx`,
`SharedPostOverlay.jsx`, `useSwipeNavigation.js`, and five of the eight composer
step components that the overlay itself does not import.

---

## 2. Account deletion could not complete, for anyone — on this line

**Fixed and proved on disposable PostgreSQL.** This was not on Phase 7's list,
and it is a Track B defect: the call arrived at `d95af5df` and has never been on
`main`, so it would have shipped on merge rather than being live now.

`purgeAccount` calls `revokeAppleForCleanup` unconditionally for every account
(`accountDeletionService.js:246-247`). That recorded a cleanup step named
`apple_revocation`. Steps are seeded once, by `request_account_deletion_v2`, as
exactly `['media','derived_data','database','sessions','retained_copies']`, and
`record_account_cleanup_step_v2` only ever UPDATEs:

```sql
UPDATE account_cleanup_steps SET ... WHERE request_id=p_request_id AND step=p_step;
IF NOT FOUND THEN RAISE EXCEPTION 'unknown_cleanup_step'; END IF;
```

So the call raised before Apple was reached. The catch block then recorded the
same unknown step again and raised a second time, `purgeAccount` returned
`{ok:false}`, and **nothing was erased** — for any account, whether or not the
person had ever used Sign in with Apple. The request stayed `purging` and the
sweep retried every ~60 seconds, forever. There is no attempt cap and no
dead-letter state, so the only visible symptom was a growing set of accounts
stuck past their thirty days.

Two more defects sat in the same four lines:

- `recordStep(requestId, token, step, errorCode)` — the fourth argument is the
  *error* code, and anything non-null there means `failed`. The success path
  passed `outcome`, so a **successful** revocation would have been recorded as a
  failure.
- `finish_account_purge_v2` requires the succeeded count to be **exactly 5**, so
  a sixth step could never have completed a purge even if its row had existed.

**Why it survived.** `appleRevocation.test.mjs` injected a stub `recordStep`, so
the SQL contract it depended on was never exercised — eight passing tests over a
call that always threw in production. The one proof that would have caught it,
`accountLifecycleWorker.pgproof.mjs`, was last touched at `e6377a28`;
`revokeAppleForCleanup` entered `purgeAccount` at `d95af5df`, which is later. It
has not been re-run since, and it needs a decrypted production recovery point,
so it could not be re-run here either.

**The fix, without a migration.** A successful revocation records no step and is
logged. A failure records against `retained_copies` — a refresh token Apple
still honours *is* an external retained copy, which is precisely what that step
attests to — and flipping it to `failed` drops the count below five, so a purge
cannot complete on a revocation nobody performed. Fail-closed, five-step
contract intact, no schema change.

**Proof.** `tests/appleRevocationCleanupStep.pgproof.mjs` runs the real
`record_account_cleanup_step_v2` and `finish_account_purge_v2` bodies, lifted
verbatim from the migration, against a disposable PostgreSQL 17.6: the old call
raises `unknown_cleanup_step`; an outcome in the error slot marks a success
`failed`; a failed step blocks completion with `cleanup_incomplete`; and the
five seeded steps complete a purge, write the erasure ledger and leave a receipt
carrying no identity. 5/5.

The unit test that encoded the bug now asserts the corrected contract, plus a
new case pinning every step name this service records against the seeded five —
the step name *was* the defect, so it is pinned rather than trusted.
`accountLifecycle.contract.mjs` gained the same guard.

### The manual review, D-1 — and a live collision with Track A

**Assessed, not automated. Track A owns this and is mid-flight on it.**

`account_copy_reviews` is checked in three places and, until now, written by
nothing: no worker, no CLI, no admin screen, no RPC. An operator had to
hand-write the row over `psql`. Four test files insert it directly because that
is the only way past the gate.

This pass first implemented a flag-gated machine clearance for verifiably clean
accounts — D-1's recommended option (b). **It has been withdrawn, and the
withdrawal is the right outcome.** Re-checking the original checkout at the end
of the pass, as the brief requires rather than trusting the revision inspected
at the start, found it moved from `main` to `track-a/a4r-deletion-and-health`
(`7c1ff7be`, branched from the same `405e5778`) carrying an untracked
`TRACK_A_2026-09-23_account_copy_review_record.sql`. Track A is repairing this
exact defect, and its migration:

- adds the decision fields the 2026-09-06 release plan always named — a named
  `reviewed_by_account_id`, an authorising `review_task_id`, an explicit
  outcome — plus one function that is the only supported way to set them;
- quotes the policy behind the gate in terms: **"Do not populate these booleans
  mechanically to unblock the scheduler."**

A machine clearance is a mechanical population however carefully it labels
itself, and a second writer on a shared table another track has an open
migration against is precisely what a coordination rule exists to prevent. So
`runCleanupPrerequisites` is untouched and the gate is unchanged.

What remains is `accountCopyInventoryService.js` as **read-only evidence**: it
assesses whether an account is a case where there is plausibly nothing to
inventory, across five categories — owned media, legacy Verse-resource and
Channel-Hub copies (read through the cleanup's own claim-scoped RPC), live
safety evidence holds, active copyright restrictions, and storage fences left
mid-removal. It shortens a reviewer's work and does none of it. Every uncertain
answer fails closed: a read that errors is `unknown`, never `empty`; an active
hold is `retained`; one unknown or one retained category anywhere makes the
account not clean; and `unknown` is reported ahead of `retained` so the worse
problem surfaces first. 6/6 tests, each asking whether an uncertain answer can
read as "nothing retained".

### What Track A needs to know — a correction this report owes them

An earlier draft of this section said Track A's Part 0 conclusion was
incomplete. **It is not, and the retraction is the point.**

Their Part 0 reports that with the copy-review row inserted by hand "the same
purge runs to completion". That is correct for `main`, which is their base and
production's: `revokeAppleForCleanup` is not there. `git merge-base --is-ancestor
d95af5df main` is false, and the call appears only on
`track-b/p2-auth-networking` and its descendants. Their analysis was right about
their branch, and checking that before asserting otherwise is the difference
between a useful handoff and a wrong one.

What they need is therefore a sequencing fact rather than a correction:

- **Today**, production deletion is blocked by their defect alone — the
  copy-review row has no writer. Their migration and CLI fix it, and the two
  real accounts on the clock are theirs to release.
- **On the day Track B merges**, this defect arrives with it, and their
  conclusion stops holding: a purge will raise at `revokeAppleForCleanup` before
  reaching the database phase, on every account, including deployments with no
  Apple configuration at all — `revokeAppleForUser` *returns* `not_configured`
  rather than throwing, so the unknown-step write is still attempted. The repair
  is in `appleRevocationService.js` on this branch and does not touch
  `accountDeletionService.js`, which they are editing.

So the merge order is free, but **both must land before any deletion is
released**, and `accountLifecycleWorker.pgproof.mjs` should be re-run after the
second of them rather than the first.

Their Part 0 also corrects the brief's framing in a way worth carrying:
`claim_account_purge_v2` has no copy-review check, so a blocked deletion burns an
attempt and writes a failed `retained_copies` step every sweep rather than
waiting quietly.

**Also fixed:** `runCleanupPrerequisites` flattened three distinct RPC failures
into one code, so `last_error_code` read "review required" for a lost claim and
sent an operator looking for work that did not exist. `purge_claim_lost`,
`admin_records_review_required` and `admin_records_erasure_or_hold_required` are
now distinguished.

**Still true and still the owner's:** an account with a genuine retained copy, a
live hold, or an unreviewed staff record still requires a human decision, and
that path has no UI. The published thirty-day timeline must be one that process
can meet.

---

## 3. Content controls: the two halves were already built

**The author-applied warning now works end to end. Phase 7's description of the
gap was wrong in a way that made it look larger than it is.**

Phase 7 said there was "no composer control". There are two, and both have
worked for a long time: `postCuration.jsx:1393` and `AestheticPhoneComposer.jsx`
each offer "Mark as NSFW", and both write `metadata.contentWarning` onto the
post. The blur renderer and the `feed.showSensitive` setting have existed just
as long. **Nothing joined them.** The blur reads `item.sensitive` /
`item.is_sensitive`; the only `sensitive` emitted anywhere in `backend-logic/`
was a hardcoded `false` on a seed-asset payload whose sole consumer does not
read the field. An author could mark a post, the mark was stored faithfully, and
every reader saw it unblurred.

So D-2 option (a) was not "build the feature" but "join the two halves". Done
with **no column and no migration**:

- `enrichFeedItemsSensitivity` projects `metadata.contentWarning` onto
  `item.sensitive` for every manifest, because the blur lives in the shared feed
  card rather than in any one recipe.
- `readContentWarning` normalises what an author sent. The create route has **no
  request schema at all** — `versePostCreateSchema.js` exists and nothing
  imports it — so `meta` is whatever JSON arrived. `meta.contentWarning ?? false`
  defended only against null and undefined: a client sending the string `"true"`
  stored a string, and the reader tests `=== true`, so the mark was accepted and
  silently dropped. Both the create and update paths now normalise.
- The safe state now holds while the answer is unknown. `feedBlock.jsx` defaulted
  `showSensitive` to `true` in two places against a declared default of `false`,
  so a marked post rendered unblurred for anyone whose settings had not resolved.

**Existing content is not relabelled.** A post written before the warning
existed carries no key, projects as not sensitive, and displays exactly as it
always has. `isSensitiveMetadata` is strict — only a real `true` counts.

**Stated plainly, because a blur is not an access control:** this is a
*disclosure* control. A failed projection read leaves items unrendered-blurred,
which is what they did before, and blurring an entire feed because one query
timed out would trade a real outage for a theoretical exposure. Content a reader
is not permitted to see must be kept out of the payload by audience and
moderation upstream — which it is.

### What this does not close, and will not pretend to

- **Main posts cannot carry a warning.** `createContentSchema` has no such
  field, its `.transform()` drops unknowns, and — decisively — **Main has no
  blur renderer at all** and does not use `feedBlock`. Adding the flag to the
  Main path would recreate the exact disconnect this section fixes. It needs a
  reader in `ProfileSection` and `FeedSection` first. Scoped in §7.
- **There is no under-18 read-side gating anywhere.** `is_minor` and `age_band`
  are computed, stored, re-checked daily — and never read by any feed, content,
  chat, room, verse-join or media path. `agePrivacyDefaults.js` gates only what
  a minor's own account *emits*. This is D-3, and it is a policy decision before
  it is code.
- **There is no pre-publication screening.** Every moderation hook fires after
  the row is committed and none blocks the response. The default policy ships
  `textBlocklist: []` and `autoRemovePatterns: []`, so text classification is
  enabled with nothing to match. Image classification exists in the Python
  worker via Cloud Vision, post-publication, and fails open silently without a
  key. This is D-2's remaining half and a provider decision.
- **`csam` escalates nowhere outside Rora.** `HARD_POLICY_REASONS` quarantines
  on the first report, which is correct and is not an NCMEC report. There is no
  external reporting path, no preservation hold, no law-enforcement route in
  code. `/child-safety` states a reporting position the code does not implement;
  Phase 7 correctly deferred naming a contact, but the operational process is
  the gap, not the page.
- **`seed_asset` is absent from `reportSchema`**, so Rora's own curated feed
  content cannot be reported by a user, though moderators can act on it.

---

## 4. Branding and remote defaults

**Every native asset on both platforms was stock Capacitor template artwork** —
15 Android launcher PNGs, 11 Android splash PNGs, the iOS 1024 app icon and its
three identical 2732px splashes — introduced by `557c77ea` and never touched.

The notification icon was worse, because it looked finished. `ic_stat_rora` has
the right name, the right five densities, the Rora rose tint, and was committed
with the push work. **It is a silhouette of the Capacitor logo.**
`notificationIcon.mjs` derives it from `mipmap-<density>/ic_launcher_foreground.png`,
and that file was the template's. The script's header states two premises — "no
vector of the Rora mark in this repo and no image library in the toolchain" —
both true when written, neither true now: `public/favi1.png` is the mark at
1024×1024 and sharp is installed in the backend workspace.

`scripts/mobile/brandAssets.mjs` generates all 41 assets from that one source,
with a `--check` mode. The mark is lifted by saturation — it is the only
saturated thing in the image, every other pixel being pure black or pure white —
using the difference as an alpha ramp rather than a threshold, so edges stay as
smooth as the original. Nothing is redesigned: the star keeps its gradient, its
proportions and its own black field, and the only change is that the circle
becomes the square a launcher wants.

Also done: the `<monochrome>` layer that Android 13+ themed icons need and had
none of; the adaptive background moved from the template's `#FFFFFF` to the
mark's own black; and the two dead Android Studio template vectors (the teal
grid and the bugdroid) deleted after confirming zero references.

**Verified by looking.** The iOS icon is the star full-bleed on black. The
notification silhouette at 24×24 — the density Android shows first — reads as
the four-point star with its hollow centre. `notificationIcon.mjs` is kept and
marked superseded, because its explanation of why a notification icon must be a
silhouette is worth having.

### Fonts

`index.html` carried eight `fonts.googleapis.com` stylesheet links and
`main.css` opened with a ninth as an `@import`. The native build rewrote neither
— its only `transformIndexHtml` touches the viewport meta — so every cold start
made nine third-party requests before the person had done anything, and first
paint depended on a network the app may not have had.

`scripts/mobile/bundleFonts.mjs` bundles the same 17 families, latin and
latin-ext, 52 files, 1.6 MiB, each with its upstream licence fetched into
`public/fonts/licenses/`. The family and weight specifications are read out of
the real `index.html` and `main.css` rather than retyped. `DM Serif Display` is
dropped: it was requested with both italic axes and is referenced nowhere in
`src/`.

**The `dist-mobile` bundle now contains no reference to `fonts.googleapis.com`
or `fonts.gstatic.com` at all.** That is the fallback proof: there is nothing
left to block.

One trap worth recording: `Playwrite IS` serves a single cut labelled `fallback`
with no `unicode-range`, so a subset-name filter silently dropped a family used
in 48 rules of `verse.css`. The rule is now "a Latin cut, or any block that is
the whole font".

`--check` verifies offline — that the stylesheet's files are present, that every
family has a licence, and that nothing has crept back to Google. It deliberately
does not re-fetch and compare bytes: Google reissues files under new version
paths, so that check would fail for reasons unrelated to this repository and
would need network access to pass.

### The Pinterest avatar

`profileDefaults.js` hotlinked `i.pinimg.com` for every profile rendered without
a picture, on both the frontend and the backend, for an asset not rights-cleared
for the use.

The subtlety is that the URL is copied **by value** into `notifications.pfp`,
`inbox_events.actor_pfp`, `saved_content.author_pfp` and
`friend_activity_events.payload`, none of which keeps an object key to
re-derive it from. Changing the constant alone would leave every historical row
still hotlinking. `resolveProfilePicture` — the one place a profile picture
becomes a browser value — now translates the retired URL to the local asset, so
**no row is rewritten and no migration is needed**. A row that still holds the
old URL is a true record of what was stored; what the browser is told is the
local file, which is also true.

The asset is `public/brand/default-avatar.png`, generated from the same mark. A
root-relative path resolves against the site on the web and against the packaged
bundle in the native app, and `projectMediaUrl` passes it through untouched
because it is not a Rora Storage reference.

`i.pinimg.com` remains in `mediaContract.js`'s provider-host allowlist. That is
a pass-through classification for URLs users may legitimately hold, not a
request Rora makes, and removing it would break existing content.

### iOS declarations

`NSPhotoLibraryUsageDescription` and `NSPhotoLibraryAddUsageDescription` are
removed, with the condition for restoring them written where the next person
will look. Verified first: the only capture is `devicePicker.js:29`,
`Camera.getPhoto` with `source: CameraSource.Camera` and `saveToGallery: false`;
file selection uses the document picker, which needs no purpose string; there is
no `CameraSource.Photos`, no `pickImages`, and no PhotoKit plugin. The plist
parses and retains exactly the two descriptions the app earns.

**iPad (D-10) is untouched and remains the owner's.** `TARGETED_DEVICE_FAMILY`
is still `"1,2"`. Setting it to `"1"` is a one-line change this pass will not
make on the owner's behalf, because it decides what the app is.

---

## 5. Disclosure corrections

Corrected in [the consolidated report](mobile-construction-phase-07.md) itself,
not appended:

**The push token.** Part IV §1 said "the provider token never leaves the
backend". It reaches APNs and FCM on every dispatch — that is the only way a
notification is delivered — and the same Part's Data safety draft already said
so ("the push token reaches Apple or Google as the delivery provider"). The
document contradicted itself and would have produced the wrong answer on both
store forms. The row now states the real path: minted by the provider,
transmitted by the client to Rora, used by Rora to address the provider; sealed
at rest, never stored client-side, kept out of logs and examples. "Server-private"
means protected from inappropriate disclosure.

**D-8** gains the two evidence corrections in §1 and the fact that Main posting
was never retired. **D-2** gains the correction that two composer controls
already exist and that the file is `verseArch/verseService.js`, not `roraArch/`.

Disclosures that **lose** a row now that the requests are gone: Google Fonts and
the Pinterest CDN. Giphy (D-9) is unchanged and still direct — the search is
proxied, the thumbnails and the chosen GIF's bytes are not.

**One third-party flow neither Phase 7 nor its inventory recorded:** nine
`images.unsplash.com` hotlinks rendered as product content in
`carDiscovery.jsx:33-68` and `carSpotLight.jsx:12`, allowlisted for pass-through
in `mediaContract.js`. It belongs in the inventory and in D-9's shape.

---

## 6. Verification

Every check below was run against the final source on this branch.

| Check | Result |
| --- | --- |
| Backend push unit and contract suite | 85/85 |
| Apple revocation unit suite | 9/9 (was 8; one added pinning the step vocabulary) |
| **Apple cleanup step — disposable PostgreSQL 17.6** | **5/5, new** |
| Copy-inventory assessment | 10/10, new |
| Content-warning contract | passed, new |
| Account lifecycle contract | **passed — was failing at the Phase 7 tip** |
| Auth OAuth contract | 88/88 |
| Inbox event vocabulary | 31/31 |
| Backend syntax gate | passed |
| Frontend mobile and release profile | 67/67 |
| Frontend account state and store controls | 41/41 |
| Native web build + private-data-plane guard | passed; 66 assets, 0 forbidden findings |
| Bundled fonts `--check` | 17 families, licences present, nothing loads from Google |
| Brand assets `--check` | all 41 match the source mark |
| Changed-file lint | 0 errors, 0 new warnings |
| Legal release readiness | exactly the four known activation issues, no `source_mismatch` |
| iOS compilation, real providers, physical devices | **not run** — no Mac, no credentials, no hardware. Phase 8 |

**Resolved during the run, recorded rather than hidden.** The first mobile build
failed with `ENOENT: dist-mobile/index.html` — the same masking Phase 7
documented, where `closeBundle` reports a missing entrypoint over the real
error. The real error was `source_mismatch:rora-frontend/src/main/MainShell.jsx`:
it is a legally bound source. Worth noting that the masking is **not
deterministic** — the identical build reported the real cause on one run and the
ENOENT on another, because both hooks reject in parallel and whichever loses the
race is what gets printed. `mobile:release` also refuses placeholder origins, so
the trial artifact needs `RORA_MOBILE_ALLOW_PLACEHOLDERS=1` with the two
`.env.native-trial.example` origins.

**Inherited and still failing:** nothing known. `accountLifecycle.contract.mjs`,
which Phase 7 recorded as a permanent inherited failure, is fixed — its three
assertions pinned implementation syntax that had legitimately moved
(`!eligibility.canDelete && !force` was removed deliberately by `c326823e` so
that owning a Verse can no longer block a deletion, `finalizeDeletedOwnerVerses`
moved into the purge transaction, and a status allow-list expression was
rewritten). They now assert the behaviour instead. `FeedSection.jsx`'s four
unused share variables and the three moderate dependency advisories are
unchanged from the base. One pre-existing `react-hooks/exhaustive-deps` warning
in `feedBlock.jsx:674` is confirmed unchanged by stashing the edit and
re-linting. No claim is made that every repository-wide test or lint run is
green.

---

## 7. Migrations, bindings and shared zones

**No migration was written and none was applied.** Every repair here is code, and
that is deliberate: the Apple cleanup-step fix, the copy-inventory clearance and
the content-warning projection each had an obvious schema-shaped solution, and
each has a correct one that needs no schema change. The three Track B migrations
Phase 7 prepared are unchanged and still unapplied to production, in the same
order, with the same concurrent-index caveat on the third.

**Source bindings** were re-recorded for the five bound files this branch edits —
`MainShell.jsx`, `verseService.js`, `accountCleanupService.js`,
`backend-logic/package.json` and the binding file itself — as a final
bindings-only step, per the established workflow. No document, catalog,
selection, prerequisite or release-state change; `activationAllowed` untouched.
`checkLegalRelease` reports exactly its four known activation issues and no
`source_mismatch`. **Re-run the binding step after any rebase.**

**Shared-zone touches.** Of Phase 7's 22 overlapping paths this branch touches
**one**: `shared/legal/release.json`, bindings only — recompute after combining
source, never copy either branch's hashes. `src/main.jsx` is untouched here. The
`inbox_events` index still needs the schema owner's review, as it has since
Phase 7.

---

## 8. Owner actions

Only genuine decisions and external actions remain.

1. **Deletion owners — Track A / A4R and this branch hold two halves of one
   repair, and neither alone is enough.** Track A's
   `TRACK_A_2026-09-23_account_copy_review_record` migration gives the copy-review
   attestation a supported writer; this branch fixes the `apple_revocation`
   cleanup step that raises before the database phase is reached. Sequence them
   together and re-run `accountLifecycleWorker.pgproof.mjs` afterwards. Track A's
   Part 0 concludes the purge completes once the row exists, which is correct
   for `main` — the Apple call is Track B's and has never been on `main`. It
   stops being correct the day Track B merges, so both must land before any
   deletion is released.
   No automatic clearance ships here: the policy behind the gate says not to
   populate it mechanically, and the read-only assessment is offered as evidence
   for the reviewer rather than a substitute for one. Separately, D-4 stands: the
   in-effect Privacy Policy still omits the AI processing.
2. **Product owner — D-3, the age rating, now that D-2 has an answer.** Marked
   content is real and readers honour it. What remains is (a) whether under-18
   accounts must be prevented from *seeing* marked content, which today nothing
   does, and (b) whether pre-publication screening is required, which is a
   provider decision with cost. Both store rating questionnaires depend on this.
3. **Moderation owner — the CSAE escalation path.** `/child-safety` states a
   reporting position; `csam` quarantines internally and reports to nobody. Play
   requires a named contact and an established NCMEC process, and the process is
   the gap, not the page.
4. **Release lead — D-10, iPad.** `TARGETED_DEVICE_FAMILY = "1,2"` commits to
   iPad screenshots and iPad review with no iPad layout work done. Setting it to
   `"1"` is one line in `project.pbxproj` at two configurations.
5. **Account holder** — unchanged from Phase 7: Apple's age-rating social-media
   questions, the Play child safety contact, developer account type, final app
   id, display name, version, launch regions, signing keys, provider credentials
   and the encryption export confirmation.
6. **Schema and shared-file owners** — the `inbox_events` index, the three
   migrations' order, the deletion manifest entries and the 22 overlapping
   paths. Still unreviewed.

## 9. Phase 8 handoff

[Part VII](mobile-construction-phase-07.md#part-vii--phase-8-handoff-external-validation-signing-and-submission)
and the single [deferred register](../mobile/deferred-evidence.md) stand, with
these changes:

- **Deletion is now testable end to end.** It was not before: the matrix row
  "Purge completion end to end" could not have passed on any device, because the
  purge raised before it began. Re-run `accountLifecycleWorker.pgproof.mjs`
  against a recovery point as the first deletion check — it has not run since
  the Apple step landed, and it is the proof that would have caught this.
- **The notification-icon row changes meaning.** It asked Phase 8 to confirm
  `ic_stat_rora` reads as a recognisable silhouette. It previously could not
  have, being the Capacitor logo. Confirm the Rora star at several densities and
  in dark mode.
- **Add**: confirm the app icon and splash on a real home screen and launch;
  confirm first paint with the device offline, now that no font request leaves
  the app; confirm a marked post blurs and that the setting unblurs it; confirm
  Main posting from the restored control on phone, tablet and desktop widths,
  including draft recovery across a process kill and a lost-response reconcile.
- **Unchanged**: everything requiring a Mac, signing, provider accounts,
  devices, beta distribution or submission. iOS has still never been compiled.

Phase 8 remains test — fix — retest. A phone test that fails is a repair
assignment with a named owner.
