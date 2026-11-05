# Text-post receipt review — carried review-pass

## Carry verdict — review-pass, 2026-11-05 UTC

PLATFORM-SWEEP r3 / imac-review-server / imac-mw34ct86-b5qt6.
Server #2033 republishes **c6294d6fa6cbcc7a521a6ee39af845fe4b9f746e** unchanged.
The completed #2029 review at **4c5bacd2bec5456d40b70ab20173c75345d4cff5**
carries by exact commit identity. The current coordinator directive explicitly
approves the server-only CI exception for this exact source: only the three
Frontend freeze assertions (two W-26 hashes and the two-GET inventory) and eleven
Legal client bindings, with zero server mismatches. This resolves the sole #2029
gate. **Verdict: review-pass, satisfies server-review.**

Fresh verification here is limited to identity and inputs: fetched the server
branch, verified all three supplied artifact SHA256s, and confirmed receipt
**ee284cc935fdbcfcaa62f0be2bd9ba28cfa26af4** differs from the source only in server
report documents. No product review, test, build or CI rerun was performed.
The original evidence below remains historical: 42/42 fixtures, 13/13 local
PostgreSQL18.4 checks, and hosted backend 297 files / 4658 tests. Local dependency
cache and synthetic-trigger limits still apply; server PostgreSQL17 proof is
separate. Raw CI remains 8/10 required green and evaluateCi=false, plus one
configured skip. The exception accepts those exact server-only failures;
**the final combined client-source and release-source must each pass every
required job without an exception.**

PS-FUNC-IOS-722 remains open/partial for client integration, original account28
unkeyed-request reconciliation and installed/live evidence. PS-UX-IOS-742 remains
open. Preserve the retained draft; the new receipt cannot attest the historical
attempt. Migration40 application and live catalog/effective grants/runtime D-066
verification remain owner-granted release steps. Prior 743/744 pass carries.
Android can incorporate the reviewed status-only receipt once, retaining frozen
operation identity and never treating unknown as permission to resend.

Evidence: `evidence/server-review-c6294d6f/carry-disposition.json`.
No product or phone action. MAIN UI TOUCHED: none. Skills used: none applicable.

## Original #2029 review — preserved historical evidence

The CI disposition requested in this section is now resolved by the carry verdict
above; the original observations and verification limits are retained unchanged.

PLATFORM-SWEEP r3 / imac-review-server / imac-mw33o9br-vzs8c.
Exact source **c6294d6fa6cbcc7a521a6ee39af845fe4b9f746e** (#2026), delta from
**a6e9cceba7fad9784e489aa97193cf8bfaa54f28** (review-pass #2023).
Receipt **8416e5e4a605a3e186ff5fb9d7659f31a63fa1f8** changes documentation only.
Pinned client for binding verification: **99c751c4a103304497535f0375abab347ddc1188**.

**Verdict: changes-required for the exact-source CI gate.** No product defect was
found in the receipt/migration delta. Source, fixture and disposable-DB facets
below are accepted and can carry by identity. PS-FUNC-IOS-722 remains open for
client integration, original-attempt reconciliation and installed/live proof;
this does not close PS-UX-IOS-742.

## Required gate disposition

Fresh GitHub job metadata and exact checkout logs confirm **8/10 required jobs
green**, one configured schema skip and raw `evaluateCi=false` on c6294d6f.

- [Frontend Lint And Build](https://github.com/iamnaym0ri/rora/actions/runs/41972610802/job/127064080554)
  fails only three inherited freeze assertions (9810/9813): W26 inventory
  `handlerBodyHash`, intent `bodyHash`, and Command Panel HTTP inventory missing
  exactly GET `/verses/:x/content-policy` and GET `/verses/showcase/public/:x/wall`.
  No extra direct route or imported-helper difference; frontend lint was skipped
  after this build failure.
- [Legal Artifact Integrity](https://github.com/iamnaym0ri/rora/actions/runs/41972610634/job/127064079949)
  fails only the eleven client bindings absent from the server-only checkout.
  All three refreshed server bindings match. Other required jobs are green.
- [Whole backend](https://github.com/iamnaym0ri/rora/actions/runs/41972610634/job/127064079960)
  passes **297 files / 4658 tests** on this exact checkout.

The standing exception expressly identifies **a6e9cceb**. Neither the current
dispatch nor #2026 grants it to c6294d6f; the server also requests a new exact-head
decision. The previous exception is not widened implicitly. Coordinator must
disposition these same inherited failures for **c6294d6fa6cbcc7a521a6ee39af845fe4b9f746e**.
After approval, server can republish the unchanged source and this completed
source review can carry without rerunning it. No backend correction, guard
weakening, client copying or blind CI rerun is requested for this gate issue.
Both combined client-source and release-source still require every job green.
This is an integration gate, not a new product defect/register item.

## Accepted receipt behavior

Contract `verse-text-post-2026-11-05.1` preserves the existing unkeyed path and
Reader/media contracts. Generic text-only keyed creates bind the authenticated
account, UUID, resolved persona, canonical target and exact frozen field values
using the existing keyed verifier. Raw draft text is not copied into the receipt.
The SQL account/key transaction lock serializes original, late and competing
requests. The post, existing post triggers and receipt commit atomically;
refusal consumes the same identity. Changes to a committed target/persona/body
conflict instead of making another post.

GET status requires authentication and its own rate limit. Actual source tracing
confirms fresh account hidden/deletion/restore, active persona and numeric Verse
membership/status checks before receipt lookup; the lookup is account/key scoped
and compares current persona/target. Projection reads the author's actual post
and applies target/ownership matching, private/contact access, the Verse reader
rule, moderation/lifecycle and age/content guards. The new path uses the same
projection sequence as existing Aesthetic detail. Authority reads fail closed.
The server's read-only function catalog confirms `get_verse_post` restricts rows
to the supplied owner and Verse scope; this was not inferred from mocked tests.

Unknown explicitly includes in-flight, rolled-back, never-received and historical
requests. It is never an absence receipt. Bounded recovery uses status only;
preserve the frozen key/body/draft and never create a replacement identity.
Committed-unavailable returns the original post ID without unreadable content.
Deleted posts and expired recovery do not reopen the key. Thirty-day recovery
ends with a terminal response while the compact fence remains until account
erasure. The deletion manifest and account FK cover that fence. Held own posts
use normal author projection, with no scan/review status in the response.

## Verification and limits

- C/source: **11** changed product/test paths, reviewed with touched call sites.
  Call source and migrations31–39 carry unchanged, including the 743/744 pass.
  Client/native, workflows, dependency manifests/locks, portal and embed worker
  are unchanged. No product code was edited by the iMac.
- C/input: **6/6** supplied hashes verified from fetched source/receipt;
  **357/357** source bindings and **24/24** requested client hashes match exact
  Git bytes. Only accountDeletion, verseController and verseService bindings
  changed; all other legal metadata matches, activationAllowed=false. All three
  deployment guards are false. Exactly eleven server-only client mismatches
  reproduced. Source extraction bytes and docs-only receipt checked.
- I/fixture: actual text-post handler/writer tests **17/17**, touched Reader replay
  **25/25**, total **42/42**. Includes current access loss, private/contact/reader/
  moderation/age projection orchestration, held/refused, conflict, lost response,
  late first, deletion/expiry, malformed/error and real response fixtures.
  Authority/storage/provider seams are synthetic; tests are not phone evidence.
- I/disposable-DB: exact migration40/proof, with only its launcher adapted to
  local PostgreSQL18.4, **13/13**. Includes D-066 runtime SELECT/EXECUTE, denied
  anon/authenticated, RLS, concurrent lock orderings, atomic trigger/post/receipt
  failures, restart, refusal race, deletion/expiry fences, forged payload/media
  denial, account erasure and data-preserving rollback. The publication trigger
  in this small proof is synthetic; established production trigger checks carry.
  Server's separately recorded PostgreSQL17 proof also reports13/13. The local
  temporary cluster was stopped and removed.
- C/static: changed runtime syntax and exact-delta/review whitespace checks pass;
  explicit-path redacted secret scan in the evidence folder. No production
  connection, migration application, build, install or CI rerun in this turn.

Local Node22.23.3 uses the existing review cache: Vitest4.1.11 and Zod4.3.6 differ
from lock4.1.12/4.6.7; pg8.17.2 matches. The local result is not presented as an
exact-lockfile run. Hosted exact-head whole-suite evidence is recorded separately.

## Migration40 review

SQL SHA256: `f1c4f64045bd7f180a686431b792e7e0ab92e92700c705e50490ea98152b37bd`.
Rollback SHA256: `8a724aa4c01bfce29ac42d52be5af24d2a0233981ff6e638febbb3c81df70bc5`.

Sensitive/pre-approved durable operation identity, retention and erasure work:
new table/account FK/checks/primary key, RLS with no client policy, explicit
SELECT/DELETE grant for the runtime and service-only SECURITY DEFINER commit RPC
with fixed search path. No existing rows rewritten or destructive schema change.
Runtime code writes via the RPC. Actual effective grants, including deployment
defaults, must be checked in the live catalog at the grant, as the server's
receipt requires; the disposable fixture uses newly created roles.

Apply after39 and before the API only in an owner-granted release. Lock timeout
5s; account/key advisory transaction lock is shared by commits/refusals and key
conflicts. Existing post insert triggers remain in the transaction. Rollback
requires stopping/draining keyed creates first, never routing them to the old
unkeyed writer. It locks the receipt table, disables the commit RPC and retains
posts, receipts, read access and erasure permission. Idempotent apply and rollback
were exercised. Live catalog checks and a read through the backend's actual
runtime identity (D-066) remain release steps, not completed production claims.

C/live-catalog evidence only: server's `rora_audit_ro` READ ONLY receipts show
29 post columns, 11 post triggers, the existing account primary key and owner-only
detail function. The new table is absent before application. Earlier zero-result
information_schema queries were correctly treated as audit-role visibility,
then replaced with pg_catalog reads. No personal rows were inspected here.

## Carried work and handoff

Android implements status-only recovery for this reviewed contract once the
source gate is dispositioned, preserving the original operation and newer draft
isolation, then runs the ordinary guarded build and full combined CI. Server and
coordinator retain the separately scheduled read-only reconciliation for the
account28/persona1/Verse1 unknown create at2026-11-04T21:11:14.350054Z. This new
ledger cannot attest that historical unkeyed request. No resend or cleanup of
the retained draft; no new phone attempt in this turn. 722/742 stay open.
Android's dev-only advisory triage remains separate. Calls and E2EE OFF carry.

MAIN UI TOUCHED: none. Skills used: none applicable. Five inherited untracked
paths preserved. No product edits, phone/social action, real call, production
write/deploy/environment change or user email.
CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at the containing
review documentation commit. Evidence: `evidence/server-review-c6294d6f/`.
