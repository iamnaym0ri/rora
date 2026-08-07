# Reader Participation, Presence, Discussion, Longform, and Successor Implementation Report

Date: 2026-08-06  
Brief: `docs/parking3.md`  
Execution key: `reader_participation_presence_discussion_successor`  
Baseline HEAD: `7be3b9d8ee62fe18783adf3ef3807a8e80a21161`

## 1. Executive verdict

The requested implementation is complete in source and is backed by real disposable-PostgreSQL
proofs, contract tests, production-bundle isolation, and responsive browser certification. Reader
now has one atomic Self Verse membership/identity lifecycle, compact member profiles, canonical
saves, curator favourites, bounded notes, ephemeral work presence, publication-fixed optional
discussion, semantic longform paging/focus, the requested Archive topology, and a frozen Reader
Shape Contract successor with exactly one new visual coordinate.

Production is deliberately **not declared GREEN**. Two critical migrations are authored but were
not applied, no code was deployed, and no live Reader was bound. The backend source now expects
the lifecycle and discussion RPCs, so the owner-controlled migration/deployment sequence in section
22 is a release prerequisite. Core behavior is not fixture-only: lifecycle, concurrency,
discussion refusal/nesting, privilege, rollback, and Reader work mutation were executed against
ephemeral PostgreSQL. Browser fixtures certify presentation only.

## 2. Baseline and worktree ownership

The worktree was already substantially dirty at the start of this execution. It contained the
predecessor Reader polish/Design Studio work, including the original Reader contract, preview
modules, browser suites, decision D-039, and an untracked predecessor report. Those changes were
treated as predecessor-owned and preserved. `docs/parking3.md` and the Reader stabilization
measurement ledger were also already modified and were not rewritten for this implementation.

The Channel Hub browser suites regenerate committed PNG evidence as a side effect. They changed 56
previously clean files during verification; those exact two evidence directories were restored to
their recorded versions after the assertions passed. No unrelated source was changed to make a
test pass.

## 3. Sources and authorities read

The recon covered:

- the full modifier brief, the predecessor Reader report, D-039, later Variant Layer decisions,
  production contract registry, binding lifecycle, and Reader Shape Contract modules;
- `verse_memberships`, `verse_sub_accounts`, owner creation, direct join, invite acceptance,
  rejoin, leave, Cockpit activation/deactivation, and Channel Hub moderation paths;
- the generic subaccount profile writer and Channel Hub profile/Resource Core media authorities;
- `saved_content` storage, uniqueness, navigation metadata, and existing consumers;
- `verse_chat_presence` storage and Channel Hub's lower-level presence use;
- `rora_comments`, generic interaction creation, replies, moderation hooks, block policy, and read
  filters;
- Reader metadata, work projection/mutation, routes, compiler, runtime hook, Archive, Composer,
  ReaderView, command provider, stylesheet, and visual fixtures;
- Design Studio schema, catalog, controls, preset expansion, projection, preview loaders,
  production isolation, and old/new exact binding resolution.

## 4. Pre-edit authority map

| Concern | Canonical durable/runtime owner | Reuse decision |
|---|---|---|
| Membership | `verse_memberships` | Preserved; lifecycle centralized behind transactional RPCs |
| Verse-local identity | `verse_sub_accounts` | Preserved; no Reader identity table |
| Profile content | `verse_sub_accounts.profiledata` through `verseModel.updateProfileDataForSubAccId` | Reused for member fields, notes, and favourites |
| Profile images | Resource Core profile-image descriptors/rendition gate | Reused; same-Verse/member-owned validation, no signed URL in profile projection |
| Work content/settings | canonical Self Verse post plus `metadata.reader` | Reused for `discussionEnabled`; generic `allowComments` is server-derived |
| Saves | `saved_content` | Reused; no profile JSON save array and no Reader save table |
| Presence | `verse_chat_presence` | Reused at exact Verse/work/subaccount coordinates |
| Discussion | `rora_comments` plus moderation/block authorities | Reused; Reader adds a narrow transactional creation RPC and presentation adapter |
| Presentation | Config Core / frozen Shape Contract | One successor coordinate only |

## 5. Production read-only recon

The production inspection was read-only and found:

- 31 active memberships across supported user-created Self Verses;
- zero missing membership-to-subaccount links;
- zero foreign-verse links;
- zero linked inactive/purged subaccounts;
- zero duplicate `(user_id, verse_id)` subaccount groups;
- zero duplicate canonical saved-content groups;
- unique indexes already present for active membership, Verse-scoped subaccounts, canonical saves,
  and presence `(verse_type, channel_key, subaccount_id)`;
- Reader comments and Reader work-presence rows both at zero at inspection time;
- Reader instances 183, 189, and 190 still unbound; no predecessor/successor binding required live
  rotation during this execution.

One material audit mismatch was found: production `verse_memberships` did not have the `metadata`
column that existing moderation code already reads/writes. The lifecycle migration adds the
expected JSONB column. This was not silently ignored and is part of the required release order.

`rora_comments` already had `verse_subaccount_id`, but generic interaction creation did not fill it
and selected identity by broad Verse type rather than exact Self Verse membership. Reader therefore
uses the canonical comment table while its narrow RPC binds the exact active membership/subaccount
inside the transaction.

## 6. Pass 1 checkpoint: one membership, one identity, profiles, and saves

### Atomic lifecycle

`2026-08-06_self_verse_membership_identity_authority.sql` defines three service-role-only
authorities:

- `ensure_self_verse_identity_v1` creates, replays, or reactivates the exact Verse-local identity
  and activates/links the membership in one transaction;
- `deactivate_self_verse_identity_v1` deactivates both halves atomically;
- `mutate_self_verse_membership_v1` applies status/role/metadata moderation changes and the matching
  subaccount lifecycle atomically.

The ensure path verifies a supported user-created Self Verse, takes a transaction-scoped advisory
lock on the Verse/user coordinate, refuses banned replay, preserves existing profile content,
resets purged lifecycle fields when explicitly reactivated, and converges concurrent first joins
on the existing uniqueness authority. It grants execution only to `service_role`.

Owner creation, direct join, invite acceptance, rejoin, leave, Cockpit lifecycle actions, and the
shared membership mutation path now converge on these authorities. Reader request-time authority
requires an active linked subaccount and returns a 503 unavailable state when the invariant is
broken; it never performs a hidden read-time repair.

`scripts/audits/selfVerseIdentityInvariantProbe.mjs` is dry-run by default. Mutation requires the
explicit `--apply` flag. It reports missing, duplicate, foreign, inactive, and unsupported links,
deduplicates coordinates before repair, and calls the same ensure RPC. It was not run in apply mode.

### Member profile contract

The closed projection is `reader.member_profile.v1` in behavior and exposes only:

- stable Verse-local subaccount coordinate;
- display name, managed avatar descriptor/rendition gate, biography, and up to five safe links;
- compact role metadata;
- a bounded same-Verse list of still-visible saved Reader works.

Bounds are display name 80, biography 400, links 5, link label 48, and link URL 300. Markup and
control characters are neutralized as plain text; link schemes reuse the existing absolute
HTTP/HTTPS account-URL policy. Self edits derive their target from the authenticated membership.
Owner/moderator labels do not authorize edits to another member. Blocks, active membership,
subaccount lifecycle, and exact Verse binding are rechecked on every profile read.

Avatar mutation accepts only `avatar.sq` stable Resource Core descriptors, validates that the image
is member-owned, active, visible, and in the exact Verse, and persists only the stable descriptor.
Projection resolves descriptors in one batch to Resource Core's backend rendition gate. That gate
is not a bucket path, private object path, public storage URL, or signed URL; it rechecks access
before its ephemeral redirect. Media failure degrades the avatar only.

### Saves and favourites

Reader Save/Unsave uses `saved_content` with the canonical unique coordinate
`(user_id, content_id, content_type)`, `content_type = reader_work`, source
`verse:<verseId>`, and server-authored Reader navigation metadata. Profile saves are a bounded read
model, never a writable profile array. The profile read loads saves once and resolves all referenced
posts with one `IN` query; archived, foreign, missing, blocked, and viewer-inaccessible works are
omitted. The own Saved section uses a 48-item ceiling.

Curator favourites live in the existing owner subaccount profile document as ordered
`readerFavourites`. The exact owner can store zero to three unique, active, same-Verse work IDs.
The Curator page renders them as a ranked editorial list and keeps the generic member overlay
separate.

Pass 1 checkpoint passed: the PostgreSQL lifecycle proof, Reader profile/save contracts, all
Channel Hub profile contracts, the Channel Hub profile PostgreSQL proof, and Resource Core
regressions were green.

## 7. Pass 2 checkpoint: presence, notes, discussion, and longform

### Active-reading presence

Presence reuses `verse_chat_presence` at `self_verse + work:<id> + subaccount_id`. A heartbeat is
accepted only for an active, readable, non-archived Reader work and the server-derived active
subaccount. The policy is:

- TTL: 70 seconds;
- active-view heartbeat: every 25 seconds while the document is visible;
- hidden tabs do not renew; visibility restoration sends an immediate heartbeat;
- current viewer omitted;
- multiple tabs deduplicated by subaccount;
- latest-first safe member projection;
- at most two names plus a bounded remainder in UI copy;
- opportunistic cleanup only for rows older than 24 hours.

Archive presence is resolved for the whole visible work page in one bounded table query and one
profile batch, never one request/subscription per card. No suitable existing recipe-neutral realtime
channel was present beneath the table authority. The implemented fallback is one visibility-aware
Archive refresh every 30 seconds only while Archive is active and no work/composer is open. It
refreshes the existing bounded work-page projection rather than opening N per-row polls.

### Curator notes

Notes live on the existing owner subaccount profile document as `readerNotes`. The v1 bound is seven
entries of at most 500 plain-text characters each. IDs and timestamps are server-owned; reads are
latest-first. Only the exact Reader owner may replace the bounded board. The Archive places the
curator card and notes in the requested 70/30 row and stacks them on narrow frames.

### Discussion

`discussionEnabled` is stored in canonical Reader work metadata. It may be selected during initial
publication and is preserved/fixed on later edit in v1. The server derives generic `allowComments`
from it; the client cannot spoof discussion authority through arbitrary post JSON.

`2026-08-06_reader_discussion_authority.sql` adds:

- `create_reader_comment_v1`, which validates exact Verse/work/member/subaccount, active Reader
  recipe/work state, fixed enablement, a 2,000-character ceiling, same-work reply parents, and a
  maximum root-plus-one-reply depth before inserting into `rora_comments` with
  `verse_subaccount_id`;
- `reader_discussion_previews_v1`, which batches work IDs and returns deterministic bounded latest
  previews for Archive cards.

The read adapter keyset-paginates 1–20 root comments, batches up to 100 direct replies for the root
page, runs block and canonical moderation filters, and resolves comment identities in one profile
batch. Preview content is deterministic and bounded to the latest two eligible comments per work;
there is no random database ordering or copied comment field on the work. Writes call the existing
shared moderation hook after the transactional insert. Disabled, archived, foreign, missing, and
nonmember writes fail closed.

No safe canonical per-comment delete/tombstone route was found during recon, so this pass did not
invent one. Existing moderation filtering remains authoritative. Per-comment author deletion is
explicitly deferred rather than represented by a dead UI control.

### Longform and focus

ReaderView now keeps one semantic article body and lays it out through a measured CSS multicolumn
viewport. `ResizeObserver` derives page count; Previous/Next, Arrow keys, Page Up/Down, horizontal
touch scrolling, and wheel-to-horizontal flow all address that same body. There is no hidden or
duplicated screen-reader copy.

The reading frame is 80% up to 1,200px, with the existing bounded prose measure retained. Focus is
a true fixed modal reading state: background siblings become inert, the close control receives
focus, Escape closes it, supporting references/source/discussion are hidden, reduced motion is
honored, and focus returns to the exact Focus trigger.

### Archive/UI integration

The mast now includes Saved and own Profile. The home References summary is removed; References
remains a dedicated section. The topic rail sits beside the Works heading without loaded-count
metadata in that heading. Server ordering is feature-first and stable. Featured and ordinary rows
are taller, show bounded presence/save/discussion affordances, and keep owner publication controls
separate from member actions. Curator favourites, notes, compact profiles, and profile saved-work
deep links are integrated across desktop, tablet, phone, and 200% zoom.

One real responsive defect was found in verification: six mast controls compressed below the 44px
coarse-pointer width floor at 390px. The phone/tablet nav now gives every control a 44x44 minimum
and relies on the existing contained horizontal scroller when necessary.

Pass 2 checkpoint passed in source/disposable DB/browser evidence. Production remains pending the
unapplied RPC migration and deployment.

## 8. Share Archive

Share Archive now derives a canonical archive URL by removing every query and fragment coordinate.
It uses Web Share when available, falls back to clipboard, records setup completion only after a
successful share/copy, treats user cancellation as cancellation rather than failure, and presents
plain fallback copy if both mechanisms fail. The pure URL contract proves that work, topic, saved,
section, and private fragment state cannot leak into the shared archive link.

## 9. Query/request-count ledger

| Surface/action | Bounded shape |
|---|---|
| Archive work page extras | one saved-content batch + one presence batch + one discussion-preview RPC + one profile batch for the page |
| Presence refresh | one visible Archive page refresh every 30s; no per-work timer/request |
| Active work presence | one heartbeat every 25s only while visible |
| Member profile open | exact membership/subaccount reads; one bounded save read; one post `IN` batch; at most one batched media rendition resolution |
| Saved section | one bounded canonical-save read and one post batch, limit 48 |
| Discussion page | one root page, one reply batch for its root IDs, one moderation/block pass, one profile batch |
| Discussion previews | one RPC for all work IDs on the Archive page, latest two per work |
| Curator favourites | one bounded same-Verse work validation query, maximum three IDs |

The number of supplementary Archive/profile/discussion queries does not grow once per visible work,
saved item, comment, or avatar.

## 10. Migration verdict and database proof

Both SQL changes are security/lifecycle critical and therefore retain durable repository records:

- `backend-logic/scripts/sql/2026-08-06_self_verse_membership_identity_authority.sql`;
- `backend-logic/scripts/sql/2026-08-06_reader_discussion_authority.sql`.

They were applied and reapplied idempotently only to disposable PostgreSQL 18 clusters. The combined
Reader participation proof passed 15/15: lifecycle idempotency, concurrent first join, leave,
reactivation, moderation/banned refusal, unsupported Verse refusal, service-role grants,
discussion enablement, exact identity, depth, cross-work parents, archived/foreign/nonmember
refusal, and batched preview bounds. The existing Reader work mutation PostgreSQL proof passed
13/13, including CAS, idempotency, concurrency, dependency validation, audit rollback, and index
use. No production migration was applied.

## 11. Security/adversarial matrix

| Attempt | Outcome |
|---|---|
| Unauthenticated Reader profile/participation route | denied by `requireAuth` |
| Missing/inactive membership identity | 404/503 fail-closed; no read-time writer |
| Foreign Verse profile/work/subaccount | not found without existence detail |
| Self profile edit targeting another member | impossible; target derived from membership |
| Owner/moderator edits another member merely by role | denied |
| Raw/legacy/foreign avatar value | omitted or refused; only Resource Core `avatar.sq` descriptor accepted |
| Profile private/arbitrary keys | closed-key validation/refused; never projected |
| Save replacement array through profile | impossible; saves mutate only canonical save authority |
| Saved work no longer visible/archived/foreign | omitted |
| Favourite duplicate, fourth, foreign, removed work | refused before canonical write |
| Presence body role/subaccount spoof | refused; empty body and server identity required |
| Presence foreign/hidden work enumeration | refused at exact work visibility boundary |
| Discussion disabled/archived/foreign work | read/write refusal as specified |
| Comment role/subaccount spoof | ignored/impossible; RPC binds exact active membership |
| Reply to another work or nested reply | refused transactionally |
| Blocked/moderated comment/profile | omitted through existing authorities |
| Design override carries saves/comments/notes/presence/discussionEnabled | rejected as protected/non-presentation state |
| Old/new Reader binding confusion | impossible; exact full hash lookup |

## 12. Pass 3 checkpoint: exact successor Shape Contract

The predecessor remains frozen and byte-identical:

`sha256:f2247ed40010bdde540b20ea1904167a672c802b67dfa4ee00533989cd244ed9`

The successor is frozen, source-registered, unbound, and sealed to:

`sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25`

Both use `editorial_journal / reader / 1`, Shape Contract schema 1.3.0 and presentation
capability 1.1.0. Exact registry lookup keeps the predecessor resolvable; an unbound Reader still
returns null and uses accepted stylesheet literals. No instance was stamped or rotated.

### Exact 12-coordinate ledger

| Coordinate | Base |
|---|---|
| `reader_shell.interfaceFontFamily` | `inter` |
| `reader_shell.readerBackground` | `#0A0908` |
| `top_mast.mastBackground` | `#100E0C` |
| `top_mast.verseTitleColor` | `#F1ECE0` |
| `archive_identity.displayNameColor` | `#F1ECE0` |
| `archive_identity.displayNameFontFamily` | `cormorantGaramond` |
| `archive_identity.displayNameScale` | `0.86` |
| `topic_rail.railBackground` | `#16130F` |
| `curator_card.cardBackground` | solid `#100E0C` |
| `curator_card.curatorNameFontFamily` | `cormorantGaramond` |
| `works.workTitleFontFamily` | `cormorantGaramond` |
| `discussion.discussionBackground` | `#100E0C` solid only |

The successor has eight surfaces and exactly twelve Verse-scoped owner properties. Discussion
availability, content, moderation, reply geometry, pagination, membership, saves, presence, notes,
favourites, profiles, longform page logic, and focus geometry are protected semantics.

The six existing presets remain the only preset family and account for all twelve coordinates
exactly once. Their discussion beds are:

| Preset | Discussion bed |
|---|---|
| `ivoryDossier` | `#E0D6C2` |
| `scholarlySlate` | `#161C25` |
| `independentPress` | `#15141B` |
| `fieldNotes` | `#232617` |
| `highLegibility` | `#ECECEC` |
| `emberStudy` | `#231A11` |

The existing solid-color control is reused. The projection derives safe discussion ink, dim, and
line roles from the selected bed. Literal deterministic discussion and whole-composition previews
were added; fixtures contain no production identity or content. D-040 records the successor.

## 13. Verification evidence

### Reader and shared identity/backend

- Reader metadata 61/61;
- Reader catalog/compiler 67/67;
- Reader work adapter 26/26;
- Reader canonical runtime 16/16;
- Reader participation 11/11;
- Self Verse lifecycle contract 5/5;
- Reader predecessor Shape Contract 60/60;
- Reader successor Shape Contract 10/10;
- Reader participation PostgreSQL 15/15;
- Reader work mutation PostgreSQL 13/13.

Channel Hub profile regressions: projection 52/52, model RPC 1/1, production-shaped read 3/3,
server/client parity 20/20, save 26/26, adversarial 41/41, and PostgreSQL 18/18.

Resource regressions: core 127/127, end-to-end 1/1, private storage 27/27, moderation 23/23.
Channel Hub moderation service contracts also passed.

### Design Studio

Backend registry/control/preset/materialization/runtime/binding/isolation/Channel Hub floors totaled
354 passing assertions across 17 suites. Frontend Design Studio contracts totaled 110 passing
assertions across nine suites. Fresh-build production and registry isolation each passed 12/12.

Shared Channel Hub Design Studio browser floors passed 142/142 across exact authority,
creative-freedom, real contract, and closure suites. Current repository history shows the formerly
outstanding Channel Hub ten-preset evidence generator was subsequently completed in the global
Design Studio sweep (14 suite cases / 105 evidence images). It was not rerun here because it
rewrites accepted evidence and this change does not alter Switchboard preset data.

### Browser/accessibility

- Reader final polish: full final rerun 58/58;
- Reader stabilization: 33 passed in the full run; seven obsolete home-Reference-summary
  assertions were re-expressed as dedicated References-section guarantees and all seven passed on
  focused rerun, certifying all 40 behaviors;
- Reader responsive accessibility: 35/36 in the full run, then the real phone touch-floor defect
  was fixed and the failed case passed on focused rerun, certifying all 36 behaviors;
- Reader Phase 5: three passed in the full run; three superseded home-reference assertions were
  updated and passed on focused rerun, certifying all six behaviors;
- new Reader participation browser proof: 3/3.

Reader browser coverage therefore certifies 143 behaviors. The final polish run includes zero
serious/critical axe violations on Archive, References, Curator, Archived, and Reading surfaces;
the responsive suite additionally covers semantic headings, accessible names, contrast, focus
rings, phone/tablet touch floors, Ink/Paper, 200% zoom, overflow, and reduced motion.

### Build, lint, syntax, and diff

- production Vite build: exit 0, 2,335 modules transformed;
- all modified backend JavaScript/MJS/CJS: `node --check` clean;
- scoped Reader/Design Studio ESLint: 0 errors, four fast-refresh warnings in the preview primitive
  module;
- `git diff --check`: clean;
- production bundle: one lazy Studio edge and no synthetic/fixture identity.

The repository-wide ESLint baseline is not clean: 25 errors and 75 warnings remain in unrelated
files such as Collection Atlas, Grunge, FeedSection, `verseContext`, and Vite config. The generic
backend confidence harness also reports 7/9 because it assumes a removed
`backend-logic/migrations` directory and files `016-037`; those inventory failures predate and do
not exercise this Reader change. Neither baseline was weakened or “fixed” by touching unrelated
code.

## 14. Fixed, partially fixed, deferred, and audit mismatches

### Fixed in source

- atomic Self Verse membership/subaccount create, rejoin, leave, activation, and moderation paths;
- dry-run-first invariant audit and explicit repair gate;
- compact closed Reader profiles with Resource Core avatar authority;
- canonical Save/Unsave, profile saves, Saved section, and deep links;
- ordered curator favourites (maximum three) and notes board (maximum seven);
- ephemeral exact-work presence with controlled TTL/dedupe and batched Archive projection;
- publication-fixed optional two-level moderated discussion with deterministic previews;
- semantic measured longform pages and fixed modal focus mode;
- requested mast, Works/rail, feature-first, row, 70/30, and Curator-page refinements;
- Share Archive canonical URL/Web Share/clipboard behavior;
- one-coordinate Design Studio successor with compatibility and previews;
- phone mast 44px touch-width regression found during certification.

### Partially fixed / release-blocked

- source and disposable database behavior are certified, but production cannot use the new RPC
  paths until the two migrations are applied and the backend/frontend are deployed;
- live smoke tests for real presence, profile media redirect, saves, and discussion were not run
  because shared/production mutation was forbidden.

### Deferred deliberately

- per-comment author delete/tombstone UI/API: no safe canonical authority found;
- a realtime Archive presence subscription: no suitable lower-level generic channel exists; the
  bounded visibility-aware refresh is the v1 fallback;
- successor binding/rotation: separate owner operation after release certification;
- unrelated repository lint/confidence-inventory debt.

### Audit mismatches

- production `verse_memberships.metadata` absent while existing moderation paths expect it;
- generic comment creation does not bind exact Self Verse `verse_subaccount_id`;
- predecessor browser assertions still expected the intentionally removed home References summary;
  they were replaced with assertions of the new dedicated-section rule, not weakened;
- predecessor D-040 evidence count said 9/9 after the suite gained a compatibility assertion; it is
  corrected to 10/10.

## 15. Live mutation statement

No production migration, backfill, repair, profile/save/comment/presence test write, deployment,
registry binding, binding rotation, seal, suspend/resume, commit, push, or release action occurred.
Production access was limited to read-only schema/invariant/binding inspection. Disposable
PostgreSQL clusters and synthetic browser fixtures were the only mutable test environments.

## 16. Owner-controlled release sequence

1. Review this diff and take the normal database backup/change-window precautions.
2. Apply `2026-08-06_self_verse_membership_identity_authority.sql` first. This adds the missing
   membership metadata column and installs the lifecycle RPCs required by the backend.
3. Run `selfVerseIdentityInvariantProbe.mjs` without flags and review the dry-run report. Production
   was clean at inspection time. Use `--apply` only if a newly discovered anomaly has been reviewed
   and explicit repair is authorized.
4. Apply `2026-08-06_reader_discussion_authority.sql` and verify service-role-only grants.
5. Deploy the backend. Smoke owner creation, direct join, invite join, rejoin, leave/reactivate,
   member profile self-edit, save/unsave, and disabled/enabled discussion refusal.
6. Deploy the frontend. Smoke desktop/tablet/phone Profile, Saved, presence, notes, favourites,
   discussion root/reply, pager, Focus/Escape, and Share Archive fallback.
7. Re-run the invariant audit dry-run and the production read-only binding inspection. Confirm no
   Reader was implicitly stamped.
8. Keep all existing Reader instances unbound unless the owner separately chooses Design Studio
   activation. After release certification, an explicit binding operation may bind a chosen Reader
   to the successor hash. Do not remove predecessor registry support; any predecessor-bound Reader
   must continue resolving its eleven-coordinate projection until an explicit sealed rotation.

## 17. Final status

Implementation status: **source-complete and fully certified in non-production environments**.  
Production status: **release-blocked by intentionally unapplied migrations and deployment**.  
Binding status: **predecessor and successor registered; all inspected Reader instances unbound**.
