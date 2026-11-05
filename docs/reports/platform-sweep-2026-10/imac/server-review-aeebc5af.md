# Server binding-fold review — aeebc5af

PLATFORM-SWEEP r3 / imac-review-server / imac-mw359mne-z3heo.
**Verdict: review-pass**, satisfies server-review, for
**aeebc5afa3daec6372aacbb239c42231acce461e** (#2038).
Reviewed only the binding fold over **c6294d6fa6cbcc7a521a6ee39af845fe4b9f746e**,
whose backend pass #2036 carries unchanged. Android's exact request #2035 is
**add4e8a297130ef42773d9a73fb583143a5055a8**. Both references were fetched.

## Scope and result

The only product file changed is `shared/legal/release.json`. Exactly four
existing `sourceBindings` values match both Android's
`textReceipt225Consumer.mismatches` request and SHA256 of the corresponding
Git blobs. No binding was added or removed. All other 353 entries and all
non-binding manifest fields are unchanged; `activationAllowed` remains false.
Backend, migrations, contracts, client/native code, dependency locks and
workflows have no delta on this server head. Other differences are server reports.

| Path under rora-frontend/src | Accepted SHA256 |
| --- | --- |
| platform/composerStages.js | a9ae4f53f76eb739d0908ad00a625ef17a748dfa4f7af7ec7c26b016d2371c11 |
| platform/useComposerStages.js | cd3b99899fab2c6248b0597c1ce54ecf45603594962ca8ad1103891ebe2dd64d |
| platform/ComposerRecoveryExit.jsx | c7048a98549187544251e60f0a9e369851f0e58844a8dcc08ce1fcb2414f23e1 |
| verses/authoredPosts.js | 6c1c17ad3e4a3a3f3ce3c4f7bb9a929610a4d9360a172c1cbe8dd8e66b1aea73 |

## Independent hash evidence

`python3 docs/reports/platform-sweep-2026-10/imac/evidence/server-review-aeebc5af/verify-hashes.py`
passes against fetched immutable Git blobs:

- All **5/5** supplied artifact hashes match.
- All **25/25** cumulative Android request hashes match the requested files and
  the folded manifest.
- All **357/357** source-binding hashes match when client bytes come from exact
  Android add4e8a29 and other bytes from exact server aeebc5af. Reads are in memory;
  no client files were copied or edited.
- Negative comparison with the old manifest differs on exactly the four requested
  paths. The actual server-only bytes differ on **12 client paths, zero server
  paths**, as expected before composition.
- Manifest metadata is equal; three Vercel deployment guards remain false.
  Product-delta whitespace check passes.

This is hash evidence only, not a client behavior test, build, legal readiness
approval or installed/live proof. The server's actual legal-guard execution and
Android's 150 focused / 98 adjacent / 16 browser checks remain peer evidence.
Neither was rerun here. The carried backend fixtures/SQL proof and their limits
remain in `server-review-c6294d6f.md`; 743/744 passes carry unchanged.

The current coordinator directive explicitly exempts this bindings-only head
from hosted CI and authorizes its [skip ci] publication. No hosted CI was queried
or triggered and no test suite/build/install was run. **The final combined
client-source and release-source must each pass every required CI job.**
This fold does not change the previous source's recorded raw CI results.

## Remaining work

Android incorporates this fold once, runs the intact ordinary build and full
hosted CI, and publishes the final client-source. Review of client behavior and
targeted iPhone parity remain separate. PS-FUNC-IOS-722 / PS-FUNC-WEB-461 and
PS-UX-IOS-742 / PS-UX-WEB-462 remain open for their remaining installed/live
proof; API109 is accepted at backend-source scope, not a live-release closure.

The historical account28/persona1/Verse1 text create at
2026-11-04T21:11:14.350054Z still has an unknown outcome. Preserve its retained
draft and the ten original journal rows. The new receipt cannot attest that
unkeyed attempt; read-only reconciliation must precede retry/cleanup. Migration40
application after39 beforeAPI, live effective grants/catalog and backend runtime
D-066 verification remain owner-granted release steps. PS-SEC-WEB-466 tooling
follow-up is separate. Calls/E2EE OFF and legal activation false are unchanged.

PS-3.11 and PS-3.26 remain in_progress. No new product finding. MAIN UI TOUCHED:
none. Skills used: none applicable. Five inherited untracked paths preserved.
No product edits, phone/social/call action, production read/write, migration
apply, deploy, environment change or user email.

Evidence: `evidence/server-review-aeebc5af/hash-verification.json` and
`verify-hashes.py`. CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md`
at the containing review documentation commit, cited in the handoff.
