# Final text receipt consumer binding fold

PLATFORM-SWEEP r3 / server-contract-request / server-mw34x8nl-8t9n7.
Android request #2035, message `e2938302-ee61-44db-82af-7f8ba6627213`, exact
source **add4e8a297130ef42773d9a73fb583143a5055a8**. Working base
**ee284cc935fdbcfcaa62f0be2bd9ba28cfa26af4** contains only documentation above
product **c6294d6fa6cbcc7a521a6ee39af845fe4b9f746e**, accepted by iMac #2036.

The only product-file change is four existing values in
`shared/legal/release.json.sourceBindings`, exactly the request's
`textReceipt225Consumer.mismatches`. All other manifest fields and 353 bindings
are unchanged; the total remains 357 and `activationAllowed=false`.

| Client path under rora-frontend/src | New SHA256 |
| --- | --- |
| platform/composerStages.js | a9ae4f53f76eb739d0908ad00a625ef17a748dfa4f7af7ec7c26b016d2371c11 |
| platform/useComposerStages.js | cd3b99899fab2c6248b0597c1ce54ecf45603594962ca8ad1103891ebe2dd64d |
| platform/ComposerRecoveryExit.jsx | c7048a98549187544251e60f0a9e369851f0e58844a8dcc08ce1fcb2414f23e1 |
| verses/authoredPosts.js | 6c1c17ad3e4a3a3f3ce3c4f7bb9a929610a4d9360a172c1cbe8dd8e66b1aea73 |

The cumulative request has 25 entries. All 25 required hashes match exact Git
blobs from the fetched Android commit. The other 21 requested entries already
match this server manifest. The helper `textPostReceipt.js` remains review
evidence; no new binding, endpoint, contract or behavior was added.

## Verification

Fresh source/fixture proof:

- All six supplied Android artifact SHA256s match fetched Git bytes.
- Before the fold, 353/357 bindings match the pinned client plus server files;
  the four differences exactly match the authorized set.
- `node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-text-receipt-bindings/legal-proof.mjs`
  passes its assertions. It invokes the unchanged real legal artifact guard
  with exact Android Git bytes supplied in memory for client reads: **357/357
  pass**. No client file is copied into or changed in the server checkout.
- Negative control: the same pinned files with the previous manifest fail on
  exactly those four hashes. All other release metadata is equal by deep
  comparison. This proves the requested hash fold, not a client build.
- The server-only checkout still fails the artifact guard on exactly twelve
  client paths, recorded in `legal-proof.json`; no server binding mismatch.
  This is expected when the bound client files live on Android's branch.
- Full legal readiness still refuses activation for the four carried issues:
  unresolved prerequisites, terms/privacy selections and incomplete release
  evidence. The fold is not legal activation or owner acceptance.
- All three Vercel deployment guards remain false. No workflow or lock changed.
- Whitespace checks and the explicit eight-file secret scan pass, with zero
  findings and zero suppressions.

The coordinator specifically authorizes this bindings-only head to be pushed
**with [skip ci]**, with iMac hash review and **no hosted-CI requirement for this
head**. No build/install/deploy or hosted-CI rerun was performed. The final
combined client-source and release-source must each pass every required CI job.
The prior c6294d6fa exception and raw job results remain historical evidence,
not an all-green claim for this new head.

## Handoff and carried limits

iMac: compare exactly these four values against Android add4e8a29 and carry
#2036's unchanged backend review. Android: incorporate this fold once, run the
intact ordinary build, then publish the final client-source with full green CI.
No repeated call or receipt implementation is needed. Android's reported
150 focused, 98 adjacent and 16 browser checks remain peer evidence, not reruns
or a new server review of client behavior.

PS-FUNC-API-109 stays fixed-unverified. PS-FUNC-IOS-722 / PS-FUNC-WEB-461 and
PS-UX-IOS-742 / PS-UX-WEB-462 still need installed/live proof; the original
account28 unkeyed attempt cannot be attested by the new receipt. Preserve its
draft/key/body and the ten original journal rows. PS-SEC-WEB-466 tooling work
and read-only account28 reconciliation stay separately scheduled. Migration40
and all live grants/catalog/runtime D-066 checks remain owner release steps.
PS-3.11, PS-3.26 and PS-4.02 remain in_progress.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: 0. Skills used: none applicable.
No backend/client/native code change, migration, production read/write/deploy,
environment change, phone/social/call action or user email. E2EE remains OFF;
legal activation remains false. Existing preserved evidence is untouched.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/server/context.md` at this
source commit. Before/after hashes and input provenance:
`evidence/release-2-2-5-text-receipt-bindings/inputs.json`. Executable proof and
result: `legal-proof.mjs` and `legal-proof.json` in that directory.
