# Review evidence — server 42359007

Review source: `42359007926f07ca86b299a140215aa0233d053f`.
Delta base: `1bc24f8a6314faf4b74c81ebaba1ac2b0a70f318`.
Read `../../server-review-42359007.md` for the verdict, accepted facets and limits.

All files are local review evidence. No real social action or live safety report
was made. Positive scanner answers are mocked; images are generated green
squares. Public/private key pairs are disposable fixture keys generated in memory,
never owner keys and never printed. SQL uses local loopback PostgreSQL 18.4 and
the candidate's schemas/functions; it does not connect to production.

## Inventory

| Files | Meaning |
|---|---|
| `source-integrity.json` | Six validated input hashes, full migration/rollback hashes, 349 bindings against server + exact android fc15e432, 13 cumulative request hashes, lock hash, false deploy guards. |
| Seven candidate `*-pg.txt` logs | 84 checks: takedownRequests 16; childSafetyCs1PartsSql 14; childSafetyCs6VerdictCache 8; cs2ReportCallContext 10; cs3ConversationPreservation 17; cs6OwnerHeldMedia 10; cs6ScreeningFailed 9. |
| `pgproof-local.mjs` | Review adapter substitutes the disposable cluster provider only. Starts one local loopback cluster and stops/removes it in finally. |
| `reviewerCs3Preservation.*`, corresponding log | Candidate 17-check preservation proof plus the R2 failure→delete→retry reproduction. |
| `reviewerPartMatchCache.*`, corresponding log | Candidate 8-check cache proof plus R3, real admission stage and match handler; injected parts/provider/storage and projected match-record persistence; actual cache RPCs as service_role. |
| `reviewerG2Policy.*`, corresponding log | Candidate 9-check terminal-failure proof plus R4 independent text quarantine. Captured log's `10/9` is the candidate's fixed denominator; saved script now prints the actual total. |
| `reviewer-pdf-inventory.mjs`, `pdf-inventory.txt` | Exact candidate inventory misses indirect `/Subtype`; same solid-green JPEG with direct subtype is found. |
| `benign-pdf/`, `pdfkit-check.js`, `pdfkit-check.txt` | Three generated PDFs and independent macOS PDFKit validity/render checks. The drawn indirect fixture renders the green square. |
| `worker-parts.txt`, `worker-failed.txt` | Python isolated-mode worker contracts, 18 and 8 passes. |
| `focused-vitest.txt` | 139 passes, 5 missing-PDFium environment failures. No full exact-lock PDF/audio worker certification. |
| `dependency-audit.json` | Fresh npm production advisory audit of exact candidate lock; zero vulnerabilities in all severities. |
| `sha256.json` | Digest inventory of evidence files (excluding itself). |

## Reproduction

Exact candidate files were extracted with `git archive` into the ignored local
directory `.b6-builds/platform-sweep-review-42359007/source/`. Existing cached
Node dependencies were symlinked only in that extraction. They are not an
exact-lock installation and lack PDFium/music-metadata; no dependency install,
build or application install occurred. This limitation is deliberate and visible
in the Vitest log. It does not change candidate source files.

On a host with the candidate dependencies and the existing local PostgreSQL
binary, copy the three `reviewer*.pgproof.mjs` files into the extraction's
`backend-logic/tests/` directory, then run:

```sh
NODE=/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node
SRC=/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-review-42359007/source/backend-logic
EVIDENCE=/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-42359007
"$NODE" --experimental-test-module-mocks "$EVIDENCE/pgproof-local.mjs" "$SRC" reviewerCs3Preservation
"$NODE" --experimental-test-module-mocks "$EVIDENCE/pgproof-local.mjs" "$SRC" reviewerPartMatchCache
"$NODE" --experimental-test-module-mocks "$EVIDENCE/pgproof-local.mjs" "$SRC" reviewerG2Policy
"$NODE" "$EVIDENCE/reviewer-pdf-inventory.mjs" "$SRC" /tmp/rora-review-benign-pdf
osascript -l JavaScript "$EVIDENCE/pdfkit-check.js" /tmp/rora-review-benign-pdf/direct-unused.pdf /tmp/rora-review-benign-pdf/indirect-unused.pdf /tmp/rora-review-benign-pdf/indirect-drawn.pdf
```

The adapter also permits each of the seven candidate proof names above. The
SQL proof's production-definition comparisons mean the candidate's **saved
read-only capture**, not a live query from this iMac. Changed dependencies,
PostgreSQL versions and later source revisions need to be recorded explicitly.

Worker commands were `python3 -I embed-worker/proofs/scan_parts_contract.py`
and `python3 -I embed-worker/proofs/scan_failed_contract.py` in the extraction.
The audit was `npm audit --omit=dev --ignore-scripts --json` using the exact
extracted backend lockfile. Its output is an advisory result, not an exact-lock
runtime or full-suite test result.

No runtime key, password, session token, private user value or vendor response
is included. Owner/account numbers in SQL fixtures are disposable test data.
