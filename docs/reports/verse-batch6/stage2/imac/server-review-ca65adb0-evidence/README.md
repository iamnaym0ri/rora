# ca65adb0 server delta review

Server ca65adb0097007a05613f67f26c7d18d42aa09a6, delta from e0854ff535a69717833ab50153142b5e11b187fe. Client for freeze/Phase 6: 890ddcbcc283468d3d3e4b2434a927aab1f5e429. C/I only; no phone or production work.

- Input hashes, kit verification, migration hashes, boundary-checks: exact pins; only the two-name freeze path; exactly three legal hash rebindings; one known gradlew.bat EOL archive transformation.
- `contracts-runs.json`: published tests152/152; freeze9813, operations18, isolation17, scanner24, Phase639.
- `resources-pg.txt`: exact74/74 on embeddedPG18.4 with only launcher substitution (serverPG17 evidence is separately supplied).
- `independent-pg.mjs` and output: same assertions plus four migration full-row/xmin/ctid/catalog/runtime/rollback checks,78/78. The old image-race pass carries; it is not rerun here.
- `independent-http.test.mjs` and output: prior four scenarios plus five direct readResourceObject adapter cases,9/9. Partial/revoked assertions unchanged. Admission now checks typed503+details and reads the held row from the settlement response; a local double supplies the newly introduced stored-byte read. A member is now deliberately403 underS2-23; another manager not_found is covered in the published suite. The old failure evidence is retained under server-review-e0854ff5-evidence, not rewritten.
- `phase6-delta.json`: owner predicate unchanged; corrected negative actually appends a single guard after render and asserts the mutation before use.
- `cleanup.json`: review database processes exited.

Reproduce from isolated git archives of the pinned client frontend and server backend/shared. Link existing compatible node_modules, never a live .env. `prepare-probes.py` adds only the independent review probes to the snapshot. Copy imac-pg-loader.mjs/imac-embedded-pg.mjs into snapshot tests/helpers. `run-review.py contracts|pg|http|pg-independent` uses explicit dummy environment and records commands/exit codes. Runtime is local embedded Postgres18.4; storage and HTTP identity are doubles. No worker/release/live-storage certification.

Raw test output whitespace is preserved. All fixture accounts, bodies, endpoints and verifier material are synthetic.
