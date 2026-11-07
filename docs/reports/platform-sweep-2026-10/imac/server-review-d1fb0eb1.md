# Round 2.2.6 binding/status delta — accepted delta, changes required carried

Source: `d1fb0eb1839df1fa699e78a48aa7bf6a5ab12186`, fetched from
`origin/server/platform-sweep-226`; parent and review base
`5b48bc484d0644c63a2a53b7c316cbc02fcc6a15`.
Task `imac-review-server`, execution `imac-mw6daiov-xyu8z`, input #2153.

The binding fold and PS-FUNC-API-115 fix pass this delta review. The complete
source still requires changes: findings 756–762 from verdict #2152 are unchanged.
No repeat audit or repeat reproduction of those unchanged paths was performed.
This is not a release approval or a reversal of #2152.

## Accepted delta

The product delta contains only `backend-logic/roraArch/mainController.js` and
four hashes in `shared/legal/release.json`, plus the new test and server reports.
No shared-client implementation, migration, provider adapter or native file changed.

`mainController.js:1729` now maps the specific
`SELF_VERSE_EVENT_IDENTITY_INCOMPLETE` service rejection to HTTP 400 with the
existing `{ message }` response. Authorization, rate limiting and validation
remain in place. Existing input-error responses are unchanged; a real database
failure still produces a logged, generic HTTP 500.

Independent execution of `tests/verseEventRejection115.test.mjs`: **4/4 pass**.
The negative control using the parent's controller fails the targeted assertion
with **expected 500 to be 400**; the other three tests are intentionally filtered
out in that negative run. Propose PS-FUNC-API-115 **fixed-unverified**, independently
accepted on source/fixtures. This does not claim live verification or identify
which historical client sender emitted the event.

Binding verification against Android
`7cffda6c75c3792acab3eeb616260405a31e0e91`:

- All 25 requested current/required pairs match their parent and Android blobs.
- Exactly three client bindings changed: MainShell.jsx, FeedSection.jsx, verseNav.jsx.
- The fourth changed binding matches this server's mainController.js bytes.
- All **357/357** bindings match the intended composition: Android's frontend
  plus this server's remaining bound paths. No client file was copied into the
  managed branch or the server source.
- Every non-binding release field is unchanged, including r10 selections,
  `activationAllowed=false`, `reviewedFinalDocuments=false`, and the effective date.
- Android request/report/verification artifact hashes match the supplied pins.

The server-only tree necessarily lacks the three new client bytes. That expected
composition mismatch is distinct from a defect in the fold. Android can retain
this accepted fold while incorporating the forthcoming R1–R7 correction.

## Carried requirements and CI

These paths are byte-identical to #2152's reviewed source, verified from Git
objects. Their findings remain **open**:

| Finding | Carried correction |
|---|---|
| PS-SAFE-API-756, P0 | Resumable Cloudflare preservation/reporting after the initial byte fence; owner-read failure and concurrent first intake. |
| PS-SAFE-API-757, P1 | Strict NCMEC response/HTTP validation before marking reported. |
| PS-SAFE-API-758, P1 | Durable initial-claim failure recovery and truthful manual alert. |
| PS-SAFE-API-759, P1 | Applicable PhotoDNA readiness and runtime generation before cached reuse. |
| PS-FUNC-API-760, P2 | Recipient-specific incoming-call candidates before the limit. |
| PS-LEGAL-API-761, P2 | New deletion alerts cannot be starved by older alerted reviews. |
| PS-SEC-API-762, P1 | Exact profile lookup refuses an unavailable deletion-hold check. |

The implementation and reproduction details remain in
[server-review-5b48bc48.md](server-review-5b48bc48.md) at docs commit
`8343fecabacf2502083f3c2099d2c92628c9565b`. Accepted facets from that review carry
too. The #2153 statement that no unresolved item blocks does not resolve this
independent changes-required verdict.

GitHub's exact-head workflow query returned **zero runs** for d1fb0eb1; its commit
contains `[skip ci]`. Therefore there is no hosted CI pass for this head. The
historical #282/#283 exception was source-specific and is not generalized here.
The next corrected source needs the applicable exact-head evidence or a current
coordinator disposition for a binding-only mismatch; the final combined release
must pass every required job. No workflow/guard was changed and no run triggered.
The peer's 4758/4758 whole-suite result remains attributed evidence, not rerun here.

Migrations 43–45 and L10 are unchanged; prior proof review and owner-granted
live/catalog/runtime verification requirements carry. The S-03 original-buffer
versus sealed-file recovery/key-custody disposition, real NCMEC verification,
Cloudflare enablement confirmation, owner r10 sign-off and switch-on policy gates
remain separate. Neither vendor integration was activated.

## Evidence and handoff

Evidence is C/source plus isolated fixtures. The tests used a closed loopback
database URL and the existing dependency cache with the exact pinned lockfile;
no credentials or services were accessed. Positive and negative counts and
sanitized fixture names are in `evidence/server-review-d1fb0eb1/tests.json`.
Binding, artifact and unchanged-path proofs are in `source-checks.json`; hosted
run absence is in `ci.json`.

Next: server keeps this accepted delta, fixes #2152 R1–R7 together and republishes
one corrected server-source. Do not treat this review as a full source pass.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: none. Skills used: none applicable.
No product edits, build, install, phone, provider, production, environment or email
action. Five inherited untracked paths preserved. Context updated in this docs commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-d1fb0eb1.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-d1fb0eb1/
