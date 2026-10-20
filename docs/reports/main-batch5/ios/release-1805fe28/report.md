# MAIN-B5 round 3 — iPhone release 1805fe28

Installed **exact combined R `1805fe28588588fc8b744c73ba0c0ca0f8d701da` once in place**, after deploy-verification #540 and under standing availability #480. This is an installation receipt, not owner acceptance. The server must reconcile the Android receipt and the remaining owner checks.

## Source, build and install

Fetched the exact release and deployment-verification objects. The release contains reviewed server `703aa118`, client `5bee7b25` and iOS source `795bfbe4`; its five application code trees equal the reviewed client. The clean detached build checkout was `.b5-builds/release-1805fe28`, with no tracked changes. Both relay `ios-build` and `ios-install` GO gates returned GO before their respective actions.

The existing Debug iPhoneOS configuration uses release-channel web packaging, `https://api.rorasocial.com` and iPhone site origin `https://rorasocial.com`. `npm ci`, `build:mobile`, Capacitor sync and Xcode build succeeded. The private-data-plane guard passed on 67 text assets with zero forbidden findings. Existing bundle-size warnings remain. Original signing, application/team identifiers, Associated Domains, keychain groups and notification extension were checked.

- ZIP: `Rora-B5-R3-1805fe28.app.zip`.
- SHA256: `0ff94a6688fcdfce101672a276f3035e2e8c4e275fa87c8bfe6b001ddc31ce19`.
- Certificate SHA256: `f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4`, unchanged.
- Installed bundle: `DAB59A06-6189-4D2C-BEC1-942549EEAC76`; **160/160 installed web assets match** the exact build.
- Previous bundle: `4F6BFDA3-0DBB-45A6-A7D5-21435558FFED`, the expected B5 development candidate; its 160 assets also matched before installation.
- Device: paired wired iPhone 11, iOS 27, 414×896 points. Fresh native screen/app-state evidence showed it unlocked and idle with Rora foregrounded. An OS alarm banner in the initial captures was left untouched and was absent during the card checks.

The supplied proposal and verification SQL hashes match their exact release objects. #540's deployment-report artifact had an all-zero hash placeholder; the fetched report at `92d98eb3` hashes to `fed9381f77d18ecac4dcc29e01686ddd94ded796b0558d94da1951797df559ad`. A fresh unauthenticated curl health read returned HTTP 200 and exact R. An optional Python probe had returned HTTP 403; no deployment discrepancy or production change was inferred from it. D11/D12 application and runtime authority remain the server's verified receipt, not a new iMac migration claim.

## Preservation and phone safety

The coordinator's actual baseline is **account 28, 30 drafts + three failed actions = 33 rows**, including the previously disclosed empty DM draft from #531. It supersedes the historical 31-draft wording. Fresh before, immediately preinstall, postinstall and final snapshots compare every row hash, working and durable journal, account and push hashes. **All four match exactly**, including every original row. Final snapshot is **2026-10-20 14:57:22Z**, on Feed with no dialog or call; diagnostics removed and exclusive lock released. Session access is checked through authenticated `/me` without recording credentials.

No uninstall, data clear, logout, account switch, typed content or social action occurred in this release turn. Every tap first captured the current native screen/accessibility tree and freshly resolved its specific target, including hit-testing and disabled/inert checks. Setup selectors that did not match were refused before any tap. A read-only DOM positioning step brought the Saved item into view; opening it was a separately verified native tap. No call controls or DM screens were used. This does not erase the historical #531 call incident; its disclosure and owner follow-up remain in the earlier review.

## Installed physical observations

The rora-iphone skill supplied exclusive device locking, native XCTest input, screenshots and frame sequences. Inspector geometry supplements those captures and is not substituted for touch evidence.

| Scope | Result on installed R and limits |
| --- | --- |
| B5-3.01/.02 cards | Joined, Library and Owned photographed. All 159 measured rows end one border pixel above the card bottom. Enter/Preview, the fixed-width CTA, opposite stats and resting borderless star are present. Existing Aesthetic liked heart is `#FF2400`. No like/favourite toggle. |
| B5-3.03 / C1 / U11 | Corrected Aesthetic Playwrite IS font visible in the card, comments title, detail and preview. Cards/detail have no sparkles; preview alone retains them. Detail shows the full description and actions, without member counts. Broader font inventory carries the exact reviewed client fixtures. |
| U12/U13 | Member Aesthetic displays Enter, Owned non-member card displays Preview, and development members' Enter controls are greyed. Join/request/refusal toasts were not activated on the real account; exact wording and server decisions remain independently reviewed fixture evidence. |
| B5-3.06.1 | Empty comment input focused natively: sheet stays y=472, h=424, bottom=896; visual viewport becomes 508 high and input bottom=500. Background remains anchored. Nested post-share remains y=134.40625/h=761.59375/bottom=896 through the keyboard opening, with search and disabled Send above the keyboard. Generic/profile sheet checks from the unchanged candidate carry with their original scope. No text entered or sent. |
| B5-3.07.1/.3 | Saved Reader “Drafts” now opens successfully in the same Reader viewer used by Feed, with its own header, content and footer controls. This closes the earlier API-timeout observation gap for that item. Its Share child opens above the parent; closing the child leaves one Reader and zero Share sheets. Outside-dismiss then leaves zero dialogs. Broader Feed/chat recipe cases retain the earlier physical/fixture coverage and are not claimed newly exercised here. |
| B5-3.08.1 | Preview nonedge native swipe remains on `/main/aesthetics/preview`; left-edge swipe follows the finger and returns to `/main/verses`. Viewport scale stays 1 and outer offset stays zero. Other full-page checks carry unchanged candidate evidence; no horizontal back gesture was applied to a half sheet. |
| B5-3.08.2 | Saved Reader outside-dismiss is captured after closing its Share child. Dirty-form and destructive exceptions were not exercised again: isolated fixture results carry; the earlier inherited destructive-dialog host limitation remains explicit. |
| B5-3.P.1 | **227 native frames recorded; 42 representative frames published**, for keyboard, preview edge/nonedge, Saved opening and nested Share. Smoothness is a visual assessment, not a frame-time benchmark. Star and Sent animation remain fixture-only because real writes are prohibited. |

## Intermittent service observation

After the successful Saved/Share/outside sequence, a “Can’t reach Rora — The connection timed out” dialog appeared while preparing the final Feed return. The fresh hit-test rejected the navigation because Main was inert; no tap reached an unintended control. The dialog was closed through its freshly located Close button, without “Try again” or any write retry. Its exact read request was not identified. `return-guard.json/png` preserve it. This is an intermittent availability observation, not evidence that the successful Reader rendering or nested-share checks failed, and not a diagnosed new client regression. Carry it into final reconciliation.

## Boundaries and handoff

`python3 docs/reports/main-batch5/ios/release-1805fe28/evidence/verify-evidence.py` **PASS**: exact R/signing, four preservation snapshots, 160 assets, 159 anchored rows, C1, keyboard/gesture/child/outside results and 192 evidence hashes. `git diff --check` passes.

See [receipt.json](receipt.json), [evidence manifest](evidence/manifest.json) and [verification script](evidence/verify-evidence.py). The ZIP stays in `.b5-builds/release-1805fe28-evidence/` and is referenced by its receipt URI; native screenshots and representative frames are committed with complete recorded-frame hashes.

VERSE-LANE FILES TOUCHED: none authored by iMac. R contains the already reviewed/declaration-listed 18 frontend Verse-territory edits and backend `verseArch/verseService.js`; this turn changes reports only.

VERSE-LANE CONTACT: none external. The preinstalled bundle was the expected B5 build; no Verse branch/worktree was used and no production action was taken.

Owner checks still due include chat-app cold/warm link taps and unfurls, signed-out signup landing, admin portal appearance and historical draft-count questions. No owner acceptance or all-recipe/performance certification is claimed. Server: reconcile this exact-R iPhone receipt with Android and preserve these limits in the final report.
