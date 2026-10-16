# I6 — consume the corrected iPhone Create evidence

2026-10-16. Task `android-incorporate-ios`, execution `android-mvb55ys6-ncwnk`, causation #141 / `28168a71-2edd-43e5-be2a-57e1a08b981e`. Started clean at `dc542b6edb0a9e0f24a720e4603c509a1e77acfb` on `android/main-batch4`.

**No runtime change needed for this reporting correction.** The existing U4 implementation already treats state-dependent header paint loss as unresolved. This checkpoint makes the corrected native evidence explicit in B4-12.1/.5 and links the exact successor source. Native candidate painting, independent client review and owner acceptance remain open.

## Exact source and finding

Fetched iOS [`d3a0d724f4cd57ed95fe189487e43922aed11acb`](https://github.com/iamnaym0ri/rora/commit/d3a0d724f4cd57ed95fe189487e43922aed11acb). All five supplied artifact hashes match, including the [B4-IOS-R1 correction](https://github.com/iamnaym0ri/rora/blob/d3a0d724f4cd57ed95fe189487e43922aed11acb/docs/reports/main-batch4/ios/review-corrections/b4-ios-r1.md) and [corrected Create report](https://github.com/iamnaym0ri/rora/blob/d3a0d724f4cd57ed95fe189487e43922aed11acb/docs/reports/main-batch4/ios/unit-2-create.md). Its seven-file correction relative to `7aadf923` touches only iMac reports/evidence tooling/index. Intervening documentation since our previously consumed `c7f8c008` is not a new runtime contribution. All six checked runtime trees remain R12.

The Android agent also extracted, hash-checked and visually inspected all four original 828×1792 PNGs from that exact commit:

| Original capture | Visible result |
| --- | --- |
| `create-first-focus.png` | Create title and Back are painted; background remains exposed near the keyboard accessory. |
| `create-description-typed.png` | Two-line text/caret painted; title and Back absent. |
| `create-description-multiline-settled.png` | Five-line text/caret painted; title and Back absent, form content occupying the top region. |
| `create-user-scroll.png` | Title and Back painted after text clearing, keyboard close/reopen and a user swipe. |

The published command ledger independently yields **46.482732 seconds** from last multiline typing receipt `08:47:20.955990` to delayed capture receipt `08:48:07.438722` UTC. Only a screenshot and read-only geometry inspection intervene. That proves absence in a delayed sample, not continuous absence for the entire interval; receipt times do not identify compositor times. The later visible header follows further input and is not proof of spontaneous recovery in the same multiline state.

The unchanged `settledNativeHeaderAndKeyboard` AX field reports expected frames and `isVisible=1`. Those layout/accessibility observations cannot establish painted title/Back visibility. The PNGs establish the contrasting visual states; underlying cause remains unproven. This correction neither establishes a new caret failure nor changes the already bounded Create caret observations.

## Verification and ledger disposition

[Verifier](verify-ios-6.mjs) / [receipt](ios-6-consumption.json): five exact input artifacts, four original capture hashes/dimensions, 57 unchanged published command records, unchanged geometry/AX/preservation/cleanup records, recomputed chronology and all 14 unit8 tracked files pass. Private iMac receipt bytes were not rehashed here; its reported 24-value preservation remains historical evidence, not a fresh phone boundary. The verifier does not infer paint visibility automatically.

All 306 local legal bindings match with activation false; all 112 requirement IDs remain stable. B4-12.1 now explicitly separates root pan and compensating DOM/AX bounds from delayed title/Back paint loss. B4-12.5 carries the required candidate checks for actual painting through first/lower/multiline focus, keyboard close/reopen, later inner scrolling and navigation cleanup. Independent-review, Android-installed, owner-accepted columns are not advanced. Context-only server #143 is not treated as an exact review receipt for this client.

The [U4 report](unit-4-create.md) already recorded the server's earlier paint caution and did not claim native closure. A dated addendum now links this corrected iOS publication. U4/U8 source and their existing focused test/browser evidence carry unchanged; no runtime suite or browser journey was restarted for this documentation-only task. No speculative native or shared patch is supported by the correction.

## Remaining work

Header paint and root/keyboard behavior need observation on the cleared combined candidate on both phones; DOM/AX geometry or desktop mocks alone cannot close them. Unit8 caret evidence and limitations remain unchanged. No new owner-only gesture request follows from this input, and no fresh phone availability or preservation is inferred.

No phone input, build, installation, production request, deployment, environment/schema change, social action or other-checkout edit occurred. Client/backend/native/shared runtime is unchanged from the starting checkpoint. Latest consumed iOS is now `d3a0d724`; latest consumed server remains `2739c342`. This is client-progress. The next independent implementation unit remains section9 Look Into toggle/work preview, subject to validated dispatches; the remaining batch reviews and combined delivery stay open.
