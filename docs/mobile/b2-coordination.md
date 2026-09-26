# B2 trial coordination record

Opened 2026-09-21, 22:02 UTC. Branch: `track-b/b2-device-trial`.
Isolated worktree: `/home/iamnaym0ri/projects/rora-b2-device-trial`.
Base: `f83748693d7decb0c9b7fdd2a02265e07e8b241f`.

Authorization is the operator's current `docs/parking.md` in the original worktree,
not the older committed parking file at this base. Current B1 report and
`docs/parking2.md` were read from that original worktree. The operator located both
full packets: `/home/iamnaym0ri/projects/docs/p1.md` (September 20 context) and
`/home/iamnaym0ri/projects/docs/p2.md` (September 21 Parallel Launch Packet).
Both are now available and were read. The operator also confirmed that no staging
environment exists and authorized reusing suitable infrastructure or setting one
up. The local trial setup uses fresh isolated state, never production data/keys.

## Before-edit file map

| Files | Purpose / ownership |
| --- | --- |
| `rora-frontend/package.json`, `package-lock.json`, `.gitignore` | Track B: pinned Capacitor dependencies, build commands, artifact exclusions |
| `rora-frontend/capacitor.config.ts`, `ios/`, `android/` (new) | Track B: bundled native development projects, no release credentials |
| `rora-frontend/scripts/mobile/`, `src/platform/` (new) | Track B: build/config checks, URL/trust/lifecycle/auth/share boundaries actually exercised |
| `rora-frontend/src/main.jsx`, `Auth.jsx`, `pages/Login.jsx`, `pages/Register.jsx` | Shared: native startup, session lifecycle, existing-provider handoff; native-only branches preserve web behavior |
| `rora-frontend/src/main/components/ShareSheetModal.jsx`, shared mobile primitives if needed | Shared: OS share and narrowly scoped device behavior; no recipe redesign |
| `backend-logic/mobileArch/` (new), auth callback/router integration only if justified | Track B with shared auth owner: disabled-by-default trial handoff; existing session and provider rules retained |
| `docs/mobile/`, `docs/reports/track-b-b2-device-trial-2026-09-21.md`, focused tests | Track B: exact setup, fixtures, evidence, limitations and recommendation |

Track A retains growth, claim routes, event producers and outreach. No active
Track A coordination record/assignee was found. Isolation is the conflict control:
no merge or shared-checkout edits; any shared-file hunks require reconciliation
before integration. This record does not claim Track A sign-off. Avoid the known
dirty theme, visual mock, light-theme report and parking files. No shared tables,
migrations, legal-policy changes, production configuration or deployments planned.

## Access baseline

The operator confirmed no store accounts, Mac builder or physical phones exist;
regions/deadline are undecided. Local dependency installation/build preparation is
authorized. Access blockers do not authorize publishing services or spending money.
Record physical tests and operator experience acceptance as pending until observed.

## Shared-zone change log (2026-09-21)

| Track | Zone/change | Requested reviewer / status |
| --- | --- | --- |
| B | Bootstrap, auth provider and login/register native-only behavior | Track B strategy + Track A auth owner; pending, no merge |
| B | SSE lifecycle, shared overlay dismissal and native share button | Track B strategy + Track A frontend owner; pending |
| B | Existing OAuth router hooks; disabled-by-default Redis handoff module | Track B strategy + auth/security owner; pending |
| B | Fresh local Supabase/Redis environment using existing images and schema-only export | Track B strategy; isolated local state only |

The packets preserve immutable Verse identity and existing recipe/compiler,
permissions, backend private data plane, media audience controls, 16+ eligibility,
and 30-day deletion. No new shared-table design, growth claims or outreach action
is part of this branch. Packet decision numbers are not assumed current; proposals
in the report require the strategy agent to reconcile the current decision log.

Additional reviewed shared touch: `shared/legal/release.json` refreshes only five
source fingerprints for the authorized router/bootstrap/auth diffs. Catalog text,
selected documents, activation and prerequisite flags remain byte-for-byte
unchanged. The existing artifact guard verifies this distinction. Reviewer:
Track B strategy + legal release owner, pending integration review.

Staging found that the September 3 schema-only export lacks later auth columns.
A read-only September 21 public-schema capture was therefore made using existing
configured database access with `default_transaction_read_only=on`; only schema
metadata was retrieved. Production SQL/DDL/data were not changed. The new local
schema contains 229 public tables and no copied account rows. The initial 181-table
attempt is superseded, not accepted as a current environment.

During final verification, the original checkout also gained concurrent edits to
`backend-logic/verseArch/translation/core/modelProvider.mjs`,
`backend-logic/verseArch/translation/translationRoutes.js`, new
`backend-logic/verseArch/outreach/` and
`backend-logic/scripts/sql/TRACK_A_2026-09-21_verse_outreach_drafts.sql`. They are
not part of this isolated branch and were left untouched. Their presence does
not constitute shared auth/frontend review or approval.
