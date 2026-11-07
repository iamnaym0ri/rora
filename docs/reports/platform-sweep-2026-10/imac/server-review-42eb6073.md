# Round 2.2.6 sealed-facts proof correction

Source `42eb6073803435c399c5a82dd0dc7f47a39cb5ec`, fetched from
`origin/server/platform-sweep-226`; delta from the accepted
`b6efd66366ff46a530fce2b16cbb3d2073958bab` (#2171). Input #2181; task
`imac-review-server`; execution `imac-mw6wjb7k-yt40i`. Documentation parent:
`f0848b42e0311fb2a0c40c33ac22a85fe5bd670c` on `ios/platform-sweep`.

**REVIEW PASS** at source/fixture scope under the standing server-only CI disposition. The
correction addresses Android-owned PS-FUNC-INFRA-484. It is a proof expectation
correction, not a product behavior change. Prior product review #2171 carries.

## Exact delta

Only `backend-logic/tests/childSafetyL1Evidence.pgproof.mjs` and three server
documentation/evidence files changed. No product, migration, workflow, client,
native or bound file changed. `release.json` is byte-identical to b6efd663;
all 357 bindings and `activationAllowed=false` carry unchanged.

The proof's existing `shieldMatch` fixture supplies provider `arachnid_shield`
and classification `csam`. Previously accepted `matchHandling.js:386` seals
those fields in `facts.matchDetails`. The updated expected object adds exactly
that array. `assert.deepEqual` remains strict: extra, missing or different facts
still fail. The exact bytes, ciphertext hash, facts-only opening and wrong-key
rejection assertions remain unchanged. No privacy or encryption assertion was
removed or weakened.

## Security Node chain

Compared the server's `evidence/round-226/security-node-chain.txt` against the
exact `security-node` loop in `.github/workflows/backend-suites.yml`: **32
expected proofs, 32 PASS entries, 32 unique names, identical order, no missing
proof, and terminal DONE**. This explicitly includes every proof after the
previously failing first entry. The workflow uses `set -e` and runs each proof
on disposable PostgreSQL 17.

The corrected first proof reports **28 checks**; the final three report
PhotoDNA runtime bucket **9**, NCMEC state **11**, and Cloudflare notice **15**.
The receipt gives numeric counts for 24 proofs. Eight say all checks/steps
passed without a numerical count; this review does not invent a combined
assertion count. Every entry and its reported count is recorded in
[the chain table](evidence/server-review-42eb6073/proof-chain.md) and
[the structured receipt](evidence/server-review-42eb6073/proof-chain.json).

These PostgreSQL results are **server-attributed evidence**, independently
reconciled against the workflow, not a Mac rerun. This Mac has no Docker,
Podman, psql or initdb available. Independently executed on the exact archived
source: the release CI gate **11/11 pass** and `node --check` on the modified
proof **passes**. The unchanged whole Vitest result carries from b6efd663.
No build, database migration, provider call or production access occurred.

## Hosted CI and verdict

Every exact-head job has reached a terminal state. Baseline run **42414909339**
has three green jobs and Frontend Lint And Build red solely on the folded
MainShell, FeedSection and verseNav bindings. Secret Scan run **42414909378** has
both jobs green. Public Schema Exposure Gate is configured skipped. This meets
the current standing round 2.2.6 server-only disposition. Details and filtered
failure lines are in `evidence/server-review-42eb6073/hosted-ci.json`.

The four Backend Suites jobs are not triggered by a role-branch push; their
absence here is not claimed as a hosted pass. In particular, the full PG17 chain
above is local server evidence. Android must incorporate this correction once
and obtain every required hosted job green on its combined client-source; the
release-source has the same all-green requirement. The server-only exception
does not apply to either combined head. No CI gate or workflow changed.

PS-FUNC-INFRA-484 is proposed `fixed-unverified` at source/peer-disposable-proof
scope, pending the combined hosted Security Node run. Its register is Android's;
no duplicate iMac finding is created. Findings 756–762 and the previously
accepted product surfaces keep their prior states and verification limits.

Remaining release conditions carry: migration application and live catalog/
D-066 verification under the owner's grant, owner legal approval and provider
console facts, later NCMEC verification with test credentials, and the separate
S10 client-read uncertainty. PhotoDNA and automated reporting remain OFF. The
batch stays open. This review does not adjudicate the shared-client browser
results reported in Android #2179.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: zero. Skills used: none.
No product edits, build/install, phone interaction, production or environment
change, provider request or user email. Five inherited untracked entries remain.

Report: `/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-42eb6073.md`

Evidence: `/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-42eb6073/`
