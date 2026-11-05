# Release 2.2.5 corrected author-post client-source

Task: android-incorporate-server / android-mw39ucp3-yi36i. Client correction: c1fcfd0755c133d79e3de3957e5f42ed979324ea. Review delta starts at 5d5127165aa171777ca312deecc40ab9542c054c. Server fold: f780f221500516b4c7db4c17cddd54571fcb6f88, merged once at 39d59a9b73efbd249eca43d0b2cc413a9955d607. Last delivered handoff: #2048, the exact three-hash request. This report records its resolution; no new client behavior was changed in this turn.

Final client-source **8c98051d0a7a0ff542072ba0e45e53c285f914c7** passes the intact ordinary build and all ten required hosted CI jobs with no exception. It was pushed without [skip ci] to both guarded Android branches. This evidence-only checkpoint records that exact source and changes no product bytes. Prior 5d512716 CI remains historical.

## Corrected behavior and review scope

PS-UX-WEB-462 supersedes PS-UX-IOS-742; PS-FUNC-WEB-467 supersedes PS-FUNC-IOS-745. The four generic Verse composers present a normal author-only post from the durable frozen operation identity before waiting for Create or an outstanding pick-time upload. Their actual completion callbacks return immediately. Success quietly reconciles the canonical post; a definite refusal becomes the existing in-place unavailable notice. Unknown outcomes retain the original identity and no-resend fence without exposing a scan or upload state.

A direct legacy HTTP 200 {ok, postId, post} is authoritative when its IDs and available target/owner fields agree. Typed responses retain strict operation checks. Missing or ambiguous responses recover only through status; an unsupported status 404 never proves absence or permits a second Create. Matching saved drafts retire after confirmation; newer edits and account/Verse/persona boundaries remain protected. See release225-author-parity.md for implementation details and negative controls.

The cumulative delta from 5d512716 contains sixteen client/test/fixture files plus the three-value shared/legal/release.json fold. All client bytes are identical to c1fcfd075. The fold changes exactly three requested sourceBindings; all 354 others and metadata are identical. No backend, native, contract, migration, lockfile, workflow or guard edits. E2EE remains off. MAIN UI TOUCHED: none in this correction. BOUND FILES FINAL: yes.

## Verification and evidence

- INPUT/SOURCE: five supplied server artifact SHA-256 hashes verified from fetched Git blobs; all 25 cumulative requested client hashes match. inputs.json and fold-check.json record them. Backend PASS #2036 and prior binding PASS #2041 carry for unchanged bytes. Current f780 fold review was only observed starting at #2052; this report makes no unreceived peer verdict claim.
- BUILD: check_go allowed android-build. Intact npm run build passes isolation 17 files, operations 18/18, freeze 9813/9813, the Vite legal guard and Vite build. Private-data-plane assertion: 94 text assets, 9,669,144 bytes, zero forbidden findings. Existing chunk-size warning remains. Full output: evidence/release225-author-final/ordinary-build.txt.
- INTEGRITY: the unchanged assertLegalArtifactIntegrity({verifySources:true}) passes all 357 entries. activationAllowed=false; all three Vercel deployment guards=false. Lock SHA-256 remains 2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e. integrity.json and review-scope.json record the bounded scope.
- CARRIED SOURCE/FIXTURE: c1fcfd075 has 143/143 focused and adjacent Node cases, 16/16 isolated real-React Chromium checks and three before/after negative controls against 5d512716. Changed-file lint: zero errors, one existing warning. These client bytes did not change, so those tests were not repeated. No installed/live proof is claimed.
- HOSTED CI: the unchanged infra/release/ciGate.mjs returns ok=true for exact8c98051d0. All ten required jobs succeed; the configured non-required Public Schema Exposure Gate is skipped. No exception or rerun. Full API receipt: evidence/release225-author-final/ci-exact-head.json; compact jobs and exact head associations: ci-summary.json. Local whitespace and explicit-file secret scans also pass without suppressions.

## Remaining work and preservation

Independent server client review and targeted iMac parity follow the corrected all-green source. This is source/build/CI evidence, not release activation or installed/live proof. The server carries four full legal readiness prerequisite/selection/evidence failures separately from the passing artifact-integrity gate; activationAllowed remains false. Migration40 application after39, live catalog/grants/runtime D-066 checks and deployment remain owner-granted release work. Keep historical account28 unknown-create reconciliation separate and read-only before any cleanup or replay. PS-SEC-WEB-466 tooling advisories remain separately scheduled (three high/nine moderate development entries, prior production audit zero); no dependency change was made.

No phone, social action, account change, install, migration apply, production write, deployment, environment change or user email occurred. A16 preservation and iMac #2046 installed5d preservation remain carried in context.md. Do not reinstall the old5d artifact or resend its unknown draft. Eighteen inherited untracked entries and the prior owned browser snapshot are preserved; two racily modified test paths are byte-identical to HEAD. All older open register IDs carry.

Skills used: none newly applicable; prior Playwright evidence carries without a browser rerun. No subagents.

## Exact-source hosted jobs

| Workflow | Required job | Result | Evidence |
| --- | --- | --- | --- |
| Rora Baseline Checks | Frontend Lint And Build | success | [job 127133409423](https://github.com/iamnaym0ri/rora/actions/runs/41994228319/job/127133409423) |
| Rora Baseline Checks | Backend Syntax Gate | success | [job 127133409903](https://github.com/iamnaym0ri/rora/actions/runs/41994228319/job/127133409903) |
| Rora Baseline Checks | Protected Data Codec | success | [job 127133409812](https://github.com/iamnaym0ri/rora/actions/runs/41994228319/job/127133409812) |
| Rora Baseline Checks | Admin Control Plane | success | [job 127133409726](https://github.com/iamnaym0ri/rora/actions/runs/41994228319/job/127133409726) |
| Secret Scan | Tracked Source Secret Guardrail | success | [job 127133409615](https://github.com/iamnaym0ri/rora/actions/runs/41994228285/job/127133409615) |
| Secret Scan | History Secret Scan | success | [job 127133409833](https://github.com/iamnaym0ri/rora/actions/runs/41994228285/job/127133409833) |
| Rora Backend Suites | Backend Vitest (whole suite) | success | [job 127133409665](https://github.com/iamnaym0ri/rora/actions/runs/41994228181/job/127133409665) |
| Rora Backend Suites | Security Node Suites | success | [job 127133409271](https://github.com/iamnaym0ri/rora/actions/runs/41994228181/job/127133409271) |
| Rora Backend Suites | Embed Worker Proofs | success | [job 127133409626](https://github.com/iamnaym0ri/rora/actions/runs/41994228181/job/127133409626) |
| Rora Backend Suites | Legal Artifact Integrity | success | [job 127133409758](https://github.com/iamnaym0ri/rora/actions/runs/41994228181/job/127133409758) |
