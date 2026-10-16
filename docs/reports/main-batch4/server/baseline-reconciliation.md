# Batch 4 baseline reconciliation — server-start

R12 remains the source baseline. The previously unreconciled iPhone publication `3a1c2cb63d762d88995cc9d4ba77c04924836853` binds to combined R12 `8de78a8b100e91055ed02401c9864bdb53af21c2`; both independent platform receipts report that same installed source. This is a read-only reconciliation of retained evidence, not a new device inspection or owner acceptance.

## Source and operative records

`git fetch origin` succeeded on 2026-10-16. The managed clone started clean on `server/main-batch4` at R12. `origin/server/feed-batch3` remains `a85ec0effb3f2ff05771f36682f68afce669bc63`, `origin/ios/feed-batch1-review` remains the iPhone receipt above, and `origin/main` remains `b4642c052118e47f296f9373b494e0deb673d1ae`. No newer combined source was present at the fetch. No other checkout was changed.

| Pin | Verified identity |
| --- | --- |
| Combined R12 | `8de78a8b100e91055ed02401c9864bdb53af21c2` |
| Client C | `5d8e78da4ccc2918678b1d188a42be6913d9bd04` |
| Server S | `79b56524cfd64e52d574a683a9f42fef4a7175e9` |
| Root tree | `617da20b62e52fe179324703d13dc4a852dd1aad` |
| Frontend tree | `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f` |
| Backend tree | `42a5b36b0708e8428afd36fa468943a7db7401fe` |
| Shared tree | `7e3ea32d9faaa120085a27c25d8c028efedbff0e` |
| Recorded API deployment | `4d2327da-13f7-48a8-9759-23fa5f62a704` |
| Operative platform handoff | `d6ead156eb56a165bf114b8c0f9a8e927996acb8` |
| Android receipt | `69b976adf2b606b79376ca0a9f12d830b65f8ff0` |

C and S are actual ancestors of R. R's frontend equals C's frontend; R's backend equals S's backend. The client's inherited older backend is not an integration source. The three operative control records at `a85ec0ef` agree on R/C/revision 12 but still say `R12_ANDROID_INSTALLED_PREFLIGHT_PASS_IPHONE_PENDING`. That is an audit mismatch resolved by this later receipt, not evidence that the iPhone still needs R12 installation. Historical controls remain untouched.

## Independent iPhone evidence consumed

The [original report](https://github.com/iamnaym0ri/rora/blob/3a1c2cb63d762d88995cc9d4ba77c04924836853/docs/reports/codex-ios-feed-batch3-r12-install-2026-10-14.md) and its immutable evidence record in-place installation, signing/session continuity, account28 and 19 preserved draft/reply rows. Fresh historical boundaries were `2026-10-15T01:45:37.421Z` and `2026-10-15T01:52:53.649Z`. All five storage hashes agree across five boundaries; pending action and mutation counts are zero, with no unknown record types. Those counts cannot substitute for a future fresh installation boundary.

The installed WKWebView comparison matched all 159 web assets. The signed Debug executable hash is `6d8964dbc8fadf3777cd594f9e814d7190791ba72931942ffe6a45a9c07c46f7`; retained app ZIP SHA256 is `a0989e65a71515e713e88d3810320f105732b89a0f3f650addea3ae3b055e1f5`. The native installed binary itself was not extracted and hashed. Identity rests on the recorded signing/install chain, registered app, installed web bytes and functioning bridge.

Existing-session API reads covered all three recipe comment/discussion routes and recipient continuation. Both original Aesthetic avatars decoded and rendered in the installed app. Cleanup records return to `/main/feed`, closed inspector sessions and removal of private inspection copies. These observations do not establish that every Reader avatar or resource works.

## Verification and carried limits

`python3 docs/reports/main-batch4/server/evidence/reconcile-baseline.py` passed. It reads immutable Git objects, independently checks actual trees and ancestry, compares source/install/artifact/preservation records, and checks same-R Android reconciliation. [Machine receipt](evidence/baseline-verification.json) includes hashes of each consumed evidence file. No phone, schema, environment or production deployment was changed.

- **Reconciled:** iPhone installation, preservation and preflight PASS with recorded limits; both platform receipts available for R12.
- **Audit mismatch:** earlier server controls' iPhone-pending state is superseded here.
- **Unverified:** initial native caret painting, trusted physical touch/keyboard/IME/accessibility behavior, and broader affected fixtures. Inspector activation is not physical gesture proof.
- **Carried:** isolated mutation/retry/access-loss evidence; per-parent reply continuation; native Verse notifications and Overview aggregation; ambiguous earlier session-reset/zero-height assertion; store and website obligations.
- **Owner accepted:** no claim. Both historical receipt acceptance fields remain pending, and the owner's Batch 4 walkthrough identifies new defects to resolve.

No build or install is required to reconcile this receipt. Batch 4 delivery still requires exact reviewed combined R, the owner's Backend live confirmation, deployment verification and separate fresh device receipts.
