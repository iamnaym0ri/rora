# Release 2.2.5 native focused-link correction

PLATFORM-SWEEP r3 / android-address-parity / android-mw41fk51-01u54. Input: iMac #2089, message 992e770f-a59f-4412-ba56-6c9466f86100. Review base b97b798a0b6105a57be60812b2470e1a6dbf5918; working base 26de17a2f952d6e857357eb124b7272cec36d42c. Prior source handoff #2087 is complete and is not repeated.

PS-FUNC-WEB-471 / PS-FUNC-IOS-747 was only partially fixed by the router change. The native URL policy dropped both focusPostId and postId at receipt and again at dispatch. The real-function negative control reproduces the failure before editing: five of ten new cases fail, including both cold and warm delivery. The corrected router never received the identifier on the installed phone.

## Narrow implementation

Only ten product lines are added to src/platform/urlPolicy.js. No routing, link-delivery, component, native, backend or shared-contract implementation changes.

| Route | Newly preserved identifier |
| --- | --- |
| /verse/:slug/feed, optional trailing slash | focusPostId |
| /verse/:slug/feed/item, optional trailing slash | postId or focusPostId, never both |
| Every other route | Neither |

Each accepted identifier is one positive decimal integer string, bounded to 19 digits using the existing post-ID convention. It is never converted to Number. Zero, leading zeros, negatives, fractions, exponent notation, whitespace/control encodings, overlong values, duplicate keys and conflicting keys are dropped. The existing path is retained for malformed new parameters; existing URL refusals remain unchanged. Extra unrecognized keys are still stripped, while existing inert allowed keys retain their behavior. Exact origins, path restrictions, credential/hash refusals, old post/sharedPost validation, OAuth isolation and the /s/... rora_web browser escape are untouched.

The two real policy passes share this correction. No general query forwarding is introduced. Product APIs still authorize the selected content. The added test module calls the actual parser, delivery guard, native link owner and dispatcher, including launch snapshots, warm callbacks, alias coalescing, distinct post IDs and account-bound share acknowledgments.

## Verification

- INPUT: fetched exact peer commit 1a089988e0801b165fdbc0052912197d4ee0b7b3 and reviewed client b97 from origin. All seven supplied artifact hashes match Git bytes; inputs.json records them. iMac #2086 also accepts the prior e942 binding fold; it is already incorporated and is not merged again.
- BEFORE: ten new real-function cases against unchanged b97 URL policy, five fail / five pass. before.txt records the missing identifiers. No production request.
- AFTER: 50/50 focused Node tests pass across nativeFocusLinks, nativeBoundaries, nativeLinkOwner, appLinks, contentLinks and deviceIntegration. This includes cold/warm HTTPS aliases and custom /s handoffs; positive and negative boundary controls; exact opaque 19-digit IDs; wrong-account/ID acknowledgments; and browser escape preservation.
- W-05: /s/post/:id still resolves to the exact profile post, and /s/verse-post/:id still resolves to the exact sharedPost target. Real-function checks cover both cold and warm delivery. Three existing real-component Chromium checks also pass: exact Main post rather than a colliding Verse-library item, paginated exact-post selection, and denied-content handling/recovery. External requests are blocked; synthetic read fixtures only. This is source/fixture evidence, not an installed W-05 claim.
- LINT: changed source and test module, zero errors and zero warnings.
- BUILD: check_go allowed the isolated browser fixture and ordinary build. Unmodified npm run build exits0: isolation17, operations18/18, freeze9813/9813, Vite and private-plane postbuild pass. Bundle94 text assets / 9,670,907 bytes / zero forbidden findings; entry index-D1pbW_IC.js. Existing mixed-import and chunk-size warnings remain.
- BINDINGS: actual unchanged legal artifact guard passes357. urlPolicy.js is not a bound file; all357 binding entries and all25 cumulative requested hashes remain unchanged. No refresh request needed. Lock SHA256 2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e unchanged. All three Vercel guards remain false; activationAllowed=false; E2EE remains off.
- HOSTED CI: all ten required jobs PASS on exact source 93affa392b63977cb40ae9b9610b5225f849607d. The unchanged ciGate returns ok=true, with zero exceptions and zero reruns. Both guarded Android branches received this source without [skip ci]. This docs-only receipt is a later [skip ci] commit; product bytes remain exact. Evidence: ci-exact-head.json and ci-summary.json.

| Required job | Result | Run |
| --- | --- | --- |
| Frontend Lint And Build | PASS | [42111134658](https://github.com/iamnaym0ri/rora/actions/runs/42111134658) |
| Backend Syntax Gate | PASS | [42111134658](https://github.com/iamnaym0ri/rora/actions/runs/42111134658) |
| Protected Data Codec | PASS | [42111134658](https://github.com/iamnaym0ri/rora/actions/runs/42111134658) |
| Admin Control Plane | PASS | [42111134658](https://github.com/iamnaym0ri/rora/actions/runs/42111134658) |
| Tracked Source Secret Guardrail | PASS | [42111134415](https://github.com/iamnaym0ri/rora/actions/runs/42111134415) |
| History Secret Scan | PASS | [42111134415](https://github.com/iamnaym0ri/rora/actions/runs/42111134415) |
| Backend Vitest (whole suite) | PASS | [42111134384](https://github.com/iamnaym0ri/rora/actions/runs/42111134384) |
| Security Node Suites | PASS | [42111134384](https://github.com/iamnaym0ri/rora/actions/runs/42111134384) |
| Embed Worker Proofs | PASS | [42111134384](https://github.com/iamnaym0ri/rora/actions/runs/42111134384) |
| Legal Artifact Integrity | PASS | [42111134384](https://github.com/iamnaym0ri/rora/actions/runs/42111134384) |

## Accepted peer proofs and remaining work

PS-UX-WEB-469 / PS-UX-IOS-748 and PS-FUNC-WEB-470 / PS-FUNC-IOS-749 move to verified at the scope of iMac #2089 installed/native evidence on b97: focus actions are reachable with 48pt minimum height; the internal edge Back closes focus and remains in Grunge V/feed. These unchanged bytes carry. Prior 742/745/746 scoped passes carry. Largest-text fixture evidence remains distinct from native acceptance.

471/747 remains fixed-unverified until corrected native delivery is checked on the iPhone. C731 cold-entry deletion remains outstanding for the same entry dependency. The coordinator schedules only those remaining targeted checks and authorizes any future fixture scope.

Peer cleanup is complete: iMac removed exact Private posts3511 and3512 once each, with DELETE200 and authenticated404 proofs. No confirmed residue remains from those posts; do not delete or recreate either. Both older account28 unknowns (#2009 and operation f7fa063d-9353-47aa-8acf-6a7507b1667e) remain untouched and UNKNOWN. No resend/discard/cleanup/absence inference; identity-bound server reconciliation stays separate. Final peer preservation21:00:33.234Z: account28/MainFeed, zero dialogs, all12 original recovery rows unchanged, working=durable61db9bf80c57fd9c85e8ed44a25a4afc66237b7a9884852fefa90e5e531f24f6.

No Android phone or social action. A16 carried preview/drafts unchanged, with no fresh preservation claim. PS466 toolchain advisories, deferred phone rows/P3s, four legal-readiness prerequisites, migrations31-40 and owner release/store steps carry separately. Replacement release assembly must also pass all ten required jobs. No deploy, environment, migration, user email or store action.

MAIN UI TOUCHED: none. BOUND FILES FINAL: yes. SWEEP-SOCIAL ledger delta: zero. Skills used: Playwright for the existing isolated component checks; no subagents. All23 preexisting worktree status entries are preserved. No reset/clean/restore or shared-daemon changes.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-native-focus.md

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-native-focus/
