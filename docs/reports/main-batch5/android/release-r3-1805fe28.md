# MAIN-B5 round 3: Android release receipt

Task `android-release`, execution `android-mvgs84re-4pvv9`, 2026-10-20.

**Exact combined R `1805fe28588588fc8b744c73ba0c0ca0f8d701da` was built and installed once in place on the Samsung A16. Account 30, all 12 existing drafts, zero pending actions, and session/push credentials were preserved.** No application source changed during this release turn.

[Machine receipt](release-r3-1805fe28/receipt.json), [build verification](release-r3-1805fe28/build-verify.json), [validated inputs and gates](release-r3-1805fe28/inputs.json).

## Authority and exact source

- Combined-source #537, owner backend-live #538, server deploy-verified #540, standing availability #480. The current coordinator explicitly reconciles the actual Android baseline to **12 drafts**, superseding the older 15-draft wording. No draft was restored or deleted.
- Fetched `origin/server/main-batch5-r`, then fast-forwarded the existing Android branch from reviewed client `5bee7b25` to **exact R**, not the later remote documentation tip. Source HEAD stayed R throughout the build. The five application trees equal the independently reviewed client: frontend src, Android, iOS, backend and portal.
- Client review #535 passes exact `5bee7b25`, closing C1; server `703aa118` is complete #527 and passed #528; iOS `795bfbe4` is complete #483 and passed #489. Prior unchanged review and fixture evidence carries.
- Proposal SHA256 `24daaf5e559cefb4bd8789bb6e43b009303e829ffc0ca0d72d88d890b850092a` and read-only verification SQL SHA256 `dee54b8ae22b72a66020aeebf7584ba7ebd78a06c9a5761bf467a33b52af52a0` match the exact R blobs.
- **Metadata mismatch:** #540's validated artifact field supplies an all-zero hash for the deployment report. The report fetched at its exact commit `92d98eb3` hashes to `fed9381f77d18ecac4dcc29e01686ddd94ded796b0558d94da1951797df559ad`; its contents agree with the structured deploy-verified message. The zero value is not reported as a successful hash match. The server should correct that artifact metadata in final reconciliation.
- Independent fresh GET `/health` returned `status: ok`, `deployedSha: 1805fe28588588fc8b744c73ba0c0ca0f8d701da`; [response](release-r3-1805fe28/health.json). Server #540 supplies the Railway/Vercel/D11/D12 verification. This agent did not deploy, change production environment variables, run SQL or repeat production mutation probes.

## Build and installation

| Item | Result |
|---|---|
| Source | `1805fe28588588fc8b744c73ba0c0ca0f8d701da` |
| Package / version | `com.rorasocial.app`, versionName `1.0.0`, versionCode **2** |
| APK SHA256 | **`8ca3c6ad50ac3fbeabf28bee807e6d81a8b6f1a3c4ec87fc1f0f2fce3b9a51e3`** |
| APK bytes | 26,585,458 |
| Signer SHA256 | **`2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`**, unchanged |
| Installed at | **2026-10-20 14:40:36 UTC** (device reports 09:40:36 local) |
| Loaded entry | `/assets/index-C3Kocl4u.js` |
| Assets | **160/160** APK public assets equal sync; **158/158** distribution files match |
| Installed artifact | Pulled `base.apk` equals the built APK byte-for-byte |
| Existing native configuration | Seven Firebase resources equal the prior installed B5 APK |
| Build channel | Release configuration, existing debug variant/original device signing, as prior deliveries |
| API / website | `https://api.rorasocial.com` / `https://app.rorasocial.com` |

`check_go(android-build)` passed before the build. `npm run build:mobile` passed command-panel 18/18, freeze 9526/9526, Vite and the private-data-plane guard (67 text assets, zero forbidden findings). Android sync passed. The first Gradle invocation stopped before compilation because this shell lacked the SDK environment. After another build GO, setting the **process-local** SDK path allowed `assembleDebug` to pass: **277 tasks, 27 executed, 250 up-to-date**. This was a local build configuration correction; no tracked source or environment file was edited.

After fresh preservation, readiness and screenshot checks, `check_go(android-install)` passed. There was exactly **one** `adb install -r`, which succeeded. No uninstall, storage clearing, account switch or forced logout. The previous installed APK matched expected development source `361ef6920`, SHA256 `66b1acc067afa13b537b56316136b8f5401bd23a4dc8c6d7d1d36aeca2b45954`; no unexpected Verse-lane build was found.

## Preservation and phone safety

| Snapshot | UTC | Account | Drafts | Pending actions |
|---|---|---:|---:|---:|
| Before build | 14:35:57 | 30 | 12 | 0 |
| Immediately before install | 14:40:14 | 30 | 12 | 0 |
| After install and launch | 14:40:58 | 30 | 12 | 0 |
| After all observations | 14:48:43 | 30 | 12 | 0 |

Every draft key/value hash and the entire journal are unchanged, including equality to the prior candidate's final snapshot. Journal SHA256: `6bbde2451c2b1331d836924376edffbb232cd3219054f8eb0af253db227e022a`. `connect.sid` and `rora_push_install` hashes match in all four snapshots; aggregate cookies change with normal CSRF rotation. Credentials and draft contents are not published.

Fresh readiness found the phone connected, awake, unlocked, on the same stationary Library screen, with no competing lock or forward and no apparent owner use. Exclusive lock held 14:35:38–14:48:45 UTC. The helper re-located each target, and current-screen inspection preceded each tap. No prohibited social control was tapped; empty search/comment fields were focused without typing. No call or DM thread was opened.

Two diagnostic attempts injected no input: a malformed selector was rejected, and a Saved Reader inner element was rejected by the hit-test because its outer saved-card wrapper owns the tap. The latter helper exit left this turn's temporary port 9222 forward; it was removed, then the freshly inspected wrapper was used successfully. No tap landed unexpectedly. Final screen is Library, keyboard closed, no lock and no forward.

## Observations on exact R

These are scoped native inputs plus screenshots, supplemented by read-only geometry. They do not certify every item, device or renderer.

| IDs | Exact-R Android evidence |
|---|---|
| B5-3.01.1–.5, .02.1, .04.1 | Joined and Library screenshots show bottom rows, no row ellipsis, fixed-width left button, larger right stats, single-line descriptions and resting borderless stars. Four Joined and 113 mounted Library cards measure their action-row bottom within **0.712 CSS px** of the card bottom (the border). Only visible examples were visually checked. Aesthetic member shows Enter; Anime non-member shows Preview. Owned is settled empty, so no Owned card is claimed. |
| B5-3.03.1–.3 | Aesthetic card, comment-title span and detail overlay compute **Playwrite IS**, whose bundled font face is loaded. Names are plain Aesthetic on these surfaces; preview alone shows **✨ Aesthetic ✨**. The detail overlay shows the full built-in description and action buttons without counts. Reader open view shows its native My Library display name. Anime uses the default Sora family. Tech/Car and other surfaces retain the independently reviewed fixtures, without a new physical claim. |
| B5-3.04.2 | Anime's formerly failing preview now loads from the deployed backend, with hero/name and **grey Join**, `aria-disabled=true`, text color `rgb(144,144,144)`, and no preview stats. Aesthetic member preview shows Enter. Neither CTA was tapped. Request/cancel/accept/decline and member Tech/Anime/Car behavior remain fixture/server proof, not live mutations. |
| B5-3.05.1–.2 | Profile Friends Activity dot is green. Saved Reader and its open view show the airplane Share icon. This is representative, not every recipe surface re-observed. |
| B5-3.06.1 | Native Samsung keyboard opened on profile Share, nested Reader Share and Verse comments. Share background remains full height; Reader share card stays **top124.8 / height707.2 / bottom832 CSS px** with and without keyboard. Comment sheet stays **top434 / height398 / bottom832**. Only field/Send positioning changes: focused profile field bottom405.71, Reader field395.71, comment field466.42, all above keyboard top474. Back restores layout. No text/recipient selection/send. Generic support-sheet physical proof carries from unchanged dev361ef; not rerun on R. |
| B5-3.07.1–.3, .08.2 | Existing Saved Reader opens the Feed open renderer with its footer actions. Share appears above it: child z2147483030 versus parent2147483001. Back closes only the child; the post remains interactive. A fresh hit-tested outside tap then closes the post. Loading initially shows the bounded loading dialog; the settled post uses the Feed renderer. No all-family or DM-context recheck is claimed. |
| B5-3.08.1 | Aesthetic preview: a slow 93-device-pixel drag from x12 (CSS x4.27, the outer gutter) springs back; an 80ms/218px flick returns to Verses. Anime preview returns with a longer edge drag. Settings Account returns to root with a fast edge flick; root returns to Verses with a long drag. No field or setting changed. DM/external-profile/nonedge/half-sheet exclusions carry prior native and fixture evidence; not all repeated here. |
| B5-3.P.1 | **30-second keyboard** and **25-second preview-edge** screen recordings retained, plus screenshots. Navigation/keyboard results verified; no frame-time certification or claim that every frame was examined. Native star/Sent animations remain unverified because no isolated mutation fixture is packaged on this real account. |
| B5-3.R.4–.5 | Exact R installed once; four preservation snapshots and pulled-APK proof pass. No Android social write, data clearing or account change this turn. This does not erase the separately disclosed iPhone #531 call/draft incident. |

U13's exact strings and variants are retained in [source evidence](release-r3-1805fe28/toast-source.txt): green `Favourited` only on favourite; red development/locked/10-recipient messages. These outcomes were not triggered on account 30. Other share selections, the ten cap, Sent, privacy and join-request mutations retain their isolated tests and independent review.

## Verification, limits and reconciliation

- `verify-preservation.py --write` and repeat verification **PASS**: exact R, four snapshots, 12 identical drafts, unchanged session/push, pulled artifact and cleanup.
- `verify-observations.py` **PASS**: recorded card geometry, loaded native font, keyboard anchoring, child stacking/outside close, preview/Settings navigation, Anime grey Join.
- Existing implementation tests and reviews carry; no unnecessary repeat of unchanged historical suites. No source edit, production action or additional installation.
- Private PNG/MP4/build logs: `C:\rw\main-b4\output\main-b5-release-1805fe28`; hashes are in the receipt. These are not committed because screenshots can contain member content.
- Still unverified on exact R: native star/Sent mutation motion, exhaustive recipe/context coverage, physical tablet, every Settings subpage, all custom dirty/destructive dialogs, real social-action outcomes and external chat-app links. Prior source-bound evidence is preserved, not upgraded into fresh observation.
- iPhone exact-R receipt and server final reconciliation remain separate. Owner checks carried from round 2 remain: cold/warm chat-app links, each unfurl, signed-out signup landing, admin portal appearance and H1. **No owner acceptance or batch completion is claimed.**

VERSE-LANE FILES TOUCHED: **none this turn**. Documentation/evidence only; prior cumulative declarations remain in [the candidate report](round3-candidate.md).

VERSE-LANE CONTACT: **none**. Expected B5 APK found; no Verse-lane branch/worktree used or source authored.

C:\rw\main-b4\docs\reports\main-batch5\android\release-r3-1805fe28.md
C:\rw\main-b4\docs\reports\main-batch5\android\release-r3-1805fe28\receipt.json
