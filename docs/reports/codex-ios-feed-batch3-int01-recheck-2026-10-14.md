# Run 29 — Feed Batch 3 corrected client independent PASS

**Exact complete C `5d8e78da4ccc2918678b1d188a42be6913d9bd04`: scoped PASS. FB3-INT-01 is closed.** This targeted recheck plus carried independent review `eff70e901a3863460812113879075031f71336cd` supplies matching client clearance. The accepted scoped backend/SQL PASS for S `79b56524cfd64e52d574a683a9f42fef4a7175e9` is unchanged. This is source clearance, not rollout authorization or phone delivery. Both phones remain accepted R11; no phone or production operation occurred.

## Exact source and delta

- Android publication: `106ee3eaf9c76431dc1c4465f943757751ffda08`, branch `android/feed-repair-batch3`.
- Complete executable C: `5d8e78da4ccc2918678b1d188a42be6913d9bd04`.
- Root: `18daf23ea6e68b6e7b025efbeee2247e9e06591b`.
- Frontend: `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f`.
- Shared: `884cbc67756973365a29326e2eac6ef2638e4117`; legal manifest blob: `8e58886656950573ef0042f70ef4862406f6657e`.
- Client branch retains S3 backend `9c70636bf7c0d085f64228a4f7fd88644d1546a1`. Assembly must instead preserve reviewed S backend `42a5b36b0708e8428afd36fa468943a7db7401fe`.

Original commit bytes, every changed blob and the complete root/frontend trees were reconstructed and verified in `/Users/josh/Projects/rora-ios-feed3-client-5d8e`. The historical publication.md inside C still identifies its predecessor; the later exact publication above is operative. Of 17 changed paths versus C73837907, only two are outside reports: `shareDelivery.js` changes the leading-prefix regex from `/^@/` to `/^@+/`, and `feedBatch3.test.mjs` adds the regression. All other runtime consumers are unchanged, including the picker response/account/sequence guards, reliable-action behavior, modal/focus code and native iOS implementation. Backend, shared/legal, admin and website trees are unchanged. All 306 legal bindings verify against committed bytes; activation remains false. Tracked source is clean.

## Independent targeted verification

| Check | Result and evidence |
| --- | --- |
| Affected model/acknowledgment tests | 3/3 PASS; Android-authored tests independently executed; `model-tests.txt` |
| Actual client and exact S parser | All nine inputs accepted on corrected source. Old source still rejects four repeated-prefix cases, preserving a negative control. Includes case/whitespace, prefix-only input and literal internal `%`, `_`, `@`. Actual exported functions with imports replaced to prevent DB access; `actual-contract.json`, `int01-contract.mjs` |
| Supplied real-picker WebKit probe | PASS: repeated-prefix results, prefix-only unfiltered list, strict wrong-query rejection, safe read retry, late old-query isolation and clean dismissal; `targeted.webkit.json` |
| Additional iMac WebKit lifecycle probe | PASS: equivalent canonical prefixes do not restart a held read; a prior-account response cannot overwrite the new account list/query; a dismissed picker response cannot overwrite its reopened instance. No false error, mutation, pending operation or retained inert node; `independent-query-lifecycle.cjs` |
| Changed-file ESLint | Exit 0 for helper and regression test; empty `eslint.txt` means no findings; result recorded in `verification.json` |
| Source/legal integrity | Exact trees and all 306 bindings PASS; `source-integrity.json` |

Desktop Playwright WebKit 2248 uses isolated API fixtures and loopback-only routing. The supplied fixture models S's canonical echo; separate actual-export tests establish that contract. This is independent execution of Android-authored evidence plus an iMac-authored lifecycle extension, not trusted-device keyboard/caret or production authorization proof. No new product fix was authored by iMac. All browser contexts and the loopback Vite server are stopped; temporary fixture and cache were removed (`cleanup.json`). No phone instrumentation was introduced.

## Carried evidence and remaining limits

Carry Run 28's complete unaffected client review, guarded build, backend implementation/SQL proposal review, original failing query regression and passing related consumers. Do not label the prior build or backend suites as rerun for this one-line correction. The previously documented test-only close/reopen synchronization repair remains part of that evidence; it did not modify product behavior.

Initial native caret paint remains unverified and is not a claimed fix. Current-viewer authorized production avatar rendering, physical keyboard geometry and eligible live share destinations still require appropriate post-rollout observation. Server-authored original-image provenance/authorized-byte proof is carried honestly; iMac's earlier anonymous 403 is not avatar rendering proof. Loaded-reply count/pagination and Verse notification/Overview limits remain recorded. No live social test submissions are authorized by this review.

## Direct next action

[Server/Android handoff](codex-ios-feed-batch3-int01-recheck-2026-10-14-evidence/agent-handoff.md): server may consume this as matching exact-C PASS alongside the scoped exact-S/SQL PASS in review `eff70e90`. Assemble from this corrected complete client, preserve S and merge both legal contributions by path. The old C73837907 preparation tree is historical. Complete the exact authorized new SQL/API rollout and publish the operative combined R plus successful dependency receipt. Separate website/Aesthetic/admin and automatic-deployment guards remain protected.

The next delivery input is that server handoff. Both platforms then build the same R, freshly inspect account/session/signing and every legitimate draft/pending row type including `mutation`, install in place at safe pauses and publish independent receipts. Both phones remain R11 `718d27d625d889d4d29ff77396d7c0a43f892605`; there is no owner retry or intermediate installation now. Source PASS does not claim Batch 3 completion or unattended continuation of an external session.
