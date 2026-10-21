# Exact-source verification

Source ad661a16398d68ed4161e6e840d2ce7a45274da5; base c9963f5161304e60a89c52dc2b8de4c6da66cfdc. Client d7e98c0f211e3d6c990a24d26839b273c3a8a605, frontend equal to106f865e7eff49d7319978dfdf5dffe606ac7715. C/I only; no phone or production work.

`verify-source.py` verifies the bounded Git diff, both supplied artifact hashes, all ten frozen value changes, product equality and every source snapshot blob. It prepares a new exact Git archive at `.b6-builds/server-review-ad661a16` and refuses to overwrite an existing snapshot. Dependencies are linked read-only from the earlier exact-lock backend dependency install; no package install and no operator environment copied.

Run from its `backend-logic` directory with Node22.23.3 on PATH:

```sh
npm run test:command-panel-phase2
```

`combined-command-panel.txt`: exit0, isolation pass, operations18/18, freeze9568/9568.

Run `compare-freeze.mjs` with `/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node`. It imports the source's pure `buildAll` and compares its output in memory with both new and old frozen values. No regeneration writes occur. `freeze-comparison.json` records no non-line drift from the new baseline and exactly10 changed values against the old baseline. Informational line positions are recorded separately, not silently altered.

`received-*` are immutable copies from the reviewed source, not new authored contracts. `source-delta.diff` captures the complete seven-file delta. `SHA256SUMS.txt` covers all evidence except itself. Earlier actual-handler/upload/Q11 tests are carried by byte identity, with their original execution scope in the prior report.

Preparation notes: initial read commands used two incorrect guessed paths, corrected by repository search; the first verifier invocation used an empty Git pathspec, corrected to `.` before any snapshot creation. These were local review-harness errors, not product failures. All final verification commands above passed.
