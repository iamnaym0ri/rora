# Final client candidate — independent delta review

**CHANGES REQUIRED**, 22 October 2026. All three #718 acceptance corrections and five named follow-ups pass their scoped re-checks. The remaining acceptance finding is Aesthetic navigation after keyboard dismissal in the newly tested NR-1/C6-NATIVE-01 class. Live legacy input visibility passes. Unchanged passes carry.

Task `imac-review-client`, execution `imac-mvj56yk5-wz9t7`, causation #720 / `ae58e2e2-e89e-4ea1-bcd8-aae8a52501e1`.

## Source and scope [C]

Client **1a41e69613a1d44c3db769445d5ff09d554f3991**, product `6416aa4e47820ed51d6bfc86aa70f6529ca07bd0`, compared with last slice #718 `43be6ef3c6d98ee10ac11123b3d631e0105ab8c1`. Review composition **b55c637f34361cdcfb3f6f3101cd379568d8f44e** adds exactly the three native files from `1a00eb448dc2ff5ff0695c1a3799c8689ed527c8`; pushed branch `ios/review-1a41e-combined`. This is a development review composition, not release R.

Eight product files changed: two Channel Hub profile stylesheets, four Command Panel presentation components, Verse Menu CSS, and phone Showcase CSS. Main, Creator, Studio, Reader, backend/shared and both native trees are unchanged in the client delta. Unchanged #718/#702/#660 passes carry by source equality; this review does not repeat nine full layout journeys. The new native coverage is only Aesthetic and live legacy, as required by NR-1/C6-NATIVE-01.

All six validated artifact hashes and **1,225** Android evidence manifest entries match exact Git blobs. The manifest also retains earlier failed attempts; its hash verification is integrity proof, not a claim those attempts passed. The scoped final peer receipt has 340 successful assertions. Independent recomputation from its captured geometry passes **146** checks: 60 keyboard containment, 28 contrast, 32 target groups, 10 exact Main returns, 16 named icon groups. Selected Android screenshots are copied without modification and retain original hashes. This is independent review of Android's evidence, not iMac operation of that phone. [Source receipt](evidence/client-review-1a41e696/source-verification.json), [Android recomputation](evidence/client-review-1a41e696/android-independent.json).

## Isolated verification [I]

**12/12 independent desktop WebKit cases pass** at 414×896: both schemes and 100/200 CSS text sizes for profile read contrast/name placement/removal targets; Showcase eleven empty work fields, discussion/reply/edit, record label and Cabinet hit testing; Menu named icons and44px targets. No changed product code was written by iMac. [Run log](evidence/client-review-1a41e696/logs/browser.log). These are browser fixtures, not native keyboard proof.

The ordinary mobile build passed command contracts 17/17, operations 18/18 and freeze 9603/9603. Both Xcode artifacts validate against the existing signer and entitlements. Ordinary ZIP `cf623eead6dac24a2b6b9930458913e8ccb5b071e91439a2139f2046fbabaec8`, fixture ZIP `47abdb052308aa612d091ea3a417db4a8ca4c01d3e7c02ec7a47bc83e37f05cd`. Ordinary has 152 assets/no fixture markers; fixture 158 assets on its separate origin. [Artifact receipt](evidence/client-review-1a41e696/artifacts.json).

Two fixture preparation attempts failed before Xcode/install because generated data and the bundled generator's relative JSON dependency had not been prepared. The final build script generates all three exact-source datasets and copies the exact test JSON into the disposable generator directory. These were reviewer harness setup issues; no product correction or failed-artifact install occurred.

## Corrected surfaces [P2, I, C]

The iPhone contributes 80 native fixture captures, 28 focus/dismiss sequences, 8 exact Main returns and 184 independent geometry/contrast/state assertions, all passing. Android contributes the exact candidate's 340 final checks and 108 captures, with 146 checks independently recomputed above. Keyboard cases retain the intended fixture text, keep the field/action visible, dismiss without outer pan, and do not lose the intended route. The rora-iphone skill (`/Users/josh/.codex/skills/rora-iphone/SKILL.md`, SHA256 `5ceb5dec338fd9571f3879d20fa98e8189017a017593c4c43613560aedf51690`) supplied the exclusive native-input/safety workflow; no new design-kit decision was made. The paired board contains original captures from both phones: [comparison](evidence/client-review-1a41e696/review-board.html), [iPhone assertions](evidence/client-review-1a41e696/native-verification.json).

| Finding | Disposition and focused evidence |
|---|---|
| I6-D-PROFILE-01 / B6-1.13,.24 | **Closed.** Porcelain read text minimum 6.113:1 over the fixed 0.72 scrim, previously 1.036:1. Foundry also passes. Both schemes at100/200 CSS text; identity remains on the canvas. `phone/F-profile-porcelain-contrast-200.json` and paired read captures. |
| I6-E-TEXT-01 / B6-1.15,.24 | **Closed.** All 11 work-form placeholders pass 4.5:1; minimum White Cube 6.316, Moss Atelier 7.347. Discussion, reply and edit use readable ink. Both schemes 100/200 CSS; native editor text retained and empty-edit pseudo style independently checked in browser. `phone/F-showcase-*-eleven-placeholders-*.json`, discussion/reply contrast and keyboard captures. |
| I6-E-COMMAND-01 / B6-1.16,.24 | **Closed.** Refresh/Open utilities are named icons with 44×44 minimum targets.72 sampled controls across 20 captures, including setup, resources, diagnostics, people and insights; both schemes/sizes. Existing handlers and authority are unchanged. `phone/F-menu-*-targets-*.json`. |
| F6-D-TARGET-01 / B6-1.13,.24 | **Closed.** Canvas/music removers 44×44; profile frames and keyboard regressions pass. |
| F6-E-META-01 / B6-1.15,.24 | **Closed.** Cabinet record label now meets contrast; readable in the light scheme. |
| F6-D-IDENTITY-01 / B6-1.13,.19 | **Closed scoped.** The name starts within the profile canvas at both tested sizes rather than overlapping outside it. |
| F6-E-CABINET-01 / B6-1.15 | **Closed scoped.** Cabinet metadata is static; its hit area no longer hides the text editor. Enter/dismiss/read-state regression passes. |
| F6-E-FIXTURE-01 / B6-1.15,.18,.23 | **Closed.** Exact corrected fixture now renders actual unbound appearance and `admission.awaiting_review`, without the previous iPhone adapter override. Both palettes remain distinct and pending media is labeled truthfully. `phone/F-unbound-*.json`. |

### Remaining native integration finding [iPhone physical component; C]

These are new coverage of the two classes expressly left open by NR-1, not re-checks of confirmed Reader/Hub/Showcase/Command/Studio behavior. Physical iPhone11/iOS27 on ordinary composition `b55c637f`, exact client `1a41e696` plus native `1a00eb448`. Live account 28, no text entered, searches submitted, posts sent or drafts modified. There is no paired Android claim for these iOS-native gate findings.

**I6-F-AESTHETIC-01 — B6-1.06,.24,.25: navigation stays hidden after keyboard dismissal.** Enter Aesthetic from Main; open Search; focus the empty search input with native touch; dismiss with native Done; close Search. Expected: keyboard closes and the Feed/Explore/Compose/Messages/You bar returns. Observed: search itself is contained at y115–157 in visible508, outer0. After dismissal the visible height returns896 and runtime inset0, but shell `data-keyboard-open=true`, bar `data-hidden=true`, opacity0, transformY92, bounds y896–988. BODY has focus and all other shell overlay flags are false. It persists through06:49:33, more than two minutes after dismissal. Compose is unreachable on that state; the fresh-target guard never tapped it. Exit still returns to Main. Re-entry remount is the available recovery, not an acceptable required user step.

Evidence: `phone/aesthetic-search-focused.json`, `aesthetic-search-dismissed.json`, `aesthetic-stale-tabbar.json`, `aesthetic-bottom-navigation.json`, `aesthetic-keyboard-state.json`; native screenshot hash and private absolute locator in the focused/dismissed receipts. Source inference: `AestheticPhoneShell.jsx:286–322` synchronously reads the CSS inset in viewport/focus listeners; `main/mobile/useKeyboardInset.js` publishes the new inset in requestAnimationFrame. The mirror can therefore retain the old value with no later signal. Causation against a prior binary was not separately measured; do not call this proven regression from1a00. **Required:** synchronize Aesthetic's keyboard state with the published value, keep native hold and Main unchanged, then prove one focused/dismissed/next-tab journey. Do not repeat passed recipe matrices.

The unfinished Compose check was completed after native exit/re-entry, without repeating Search: bar returns at y804 and Compose at805–863. Empty caption is y412.156–518.156 and Post y61.25–97.25. The native image shows the complete field outline above the floating keyboard accessory, which begins at about518.5CSSpx. Thus **input/action visibility passes** even though the conservative reported visualViewport ends508. Post remains disabled and was never pressed; Dismiss/Close preserves the empty draft. See `phone/aesthetic-compose-reentry.json`, `aesthetic-compose-focused.json`, `aesthetic-compose-dismissed.json`. Do not turn that10.156px arithmetic difference into a clipping defect; actual phone capture is the authority.

**Live legacy class — PASS scoped / B6-1.06,.25.** The authorized joined catalog has one active non-Aesthetic legacy Verse available to this account: Music Verse139, `hybrid_club`, no recipe key. Native Enter reaches `/verse/music-verse/feed`; focus its empty Search vibes field. Outer remains0, the whole field and Enter action are visibly above the floating native keyboard/accessory, and Done restores896 with no retained focus. Their bounds y475.5–517.5 exceed reported visible508 by9.5px, but the actual native image shows both complete outlines above the accessory starting around518.5. This was initially flagged by geometry; direct image review retires **I6-F-LEGACY-01 as a measurement mismatch, not a product defect**. No source fix or extra repeated test is required. Enter was disabled for the blank query and never pressed. The existing search-history failed read is separate inherited behavior, not a backend finding here.

Evidence: `phone/live-catalog.json`, `legacy-entry.json`, `legacy-search-before.json`, `legacy-search-focused.json`, `legacy-search-dismissed.json`, `legacy-return.json`; native image hashes/private absolute locators in those receipts. First-generation membership/content was not altered. This proves the reachable native class, not exhaustive testing of every first-generation configuration. Native screenshots, unlike browser geometry alone, establish field visibility.

NR-1/C6-NATIVE-01 therefore remains **uncleared**. Server must not assemble an owner/release build with this gate marked passed. Android owns the Aesthetic shared-client correction; no new native source is required by the evidence so far.

## Installation and preservation [C; iPhone physical component]

iPhone11/iOS27,414×896CSS; WDA native touch and keyboard, Inspector geometry. CSS100/200 is not OS Dynamic Type. First automation start timed out; one bounded retry connected. Native screenshots showed the existing Rora connection-timeout dialog, not an OS permission prompt. It was closed by a freshly located native tap. No owner prerequisite was needed.

Fresh pre-install account 28: **19 drafts + 3 failed actions, 0 mutations**. Journal `7cf019f54586aa314eee681546199a7d51d608694feee5e184e6dc95545cc73b`, durable equal, same as the previous completed review's final state. Fixture installed once in place at 06:19UTC after fresh gates;158/158 installed assets match. No real social write, account switch, logout, data clear or network change.

Ordinary candidate was restored once in place at 06:40UTC. All 152 installed assets match the ordinary artifact and fixture hooks are absent. Before restore, a read-only copied WebKit storage inspection proved all 22 real-origin rows, the entire working/durable journal and push state equal the initial snapshot. Final 06:52UTC `/rora/main/me` returned 200/account 28 with the same 19 drafts + 3 failed actions; **all 22 rows, entire journal, durable copy and push hashes are exactly unchanged**. Phone is on Main Feed, no dialog or keyboard, visible896/top0/scale1. WDA and both forwards stopped. [Preservation](evidence/client-review-1a41e696/phone/preservation-receipt.json), [installed assets](evidence/client-review-1a41e696/phone/ordinary-installed-assets.json), [cleanup](evidence/client-review-1a41e696/phone/cleanup.json), [native gate](evidence/client-review-1a41e696/native-gate.json).

One WDA active-app reading during fixture work returned SpringBoard before an intended tap. The guard sent no tap; fresh screenshot/app-state4 showed Rora, and the owned session's detection point was corrected before resuming the unperformed action. Aesthetic's unreachable Compose target caused bounded unsuccessful scroll attempts, then an explicit script stop; no hidden control was activated. Harness failures remain in the logs and are not disguised as product passes.

## Direction, carried proof and limits

**VERSE DIRECTION:** D1/D2/D5/D8 corrected profile and Showcase read/form surfaces retain each Verse's scheme and identity, with readable text; paired board. D3 eight exact fixture Main returns and source-equal nested navigation carry; the Aesthetic dismissal defect remains above. D4 all nine distinct layout compositions carry the earlier exact-source mapping; no redesign or repeated journey. D6 named 44pt Menu controls now pass; existing role/operation coverage carries. D7 corrected unbound fixture plus unchanged legacy/V1/V2 Studio round-trip evidence. D9 no copied Aesthetic assets; no design-source changes. D10 Main tree equal. This is scoped review evidence, not owner implementation acceptance.

- **Implemented:** android's eight-file presentation correction; iMac wrote review evidence only.
- **Independently reviewed:** requested #718 corrections and follow-ups pass. Overall client verdict changes-required solely for the Aesthetic keyboard-dismissal navigation defect above. Earlier unchanged passes remain valid.
- **Installed and observed:** ordinary development composition on iPhone and Android peer candidate artifact; not combinedR delivery. B6-1.26 remains open.
- **Owner accepted:** prior Q1–Q9 direction only, carried. No implementation acceptance claimed.
- **Unverified/carried:** exhaustive OS Dynamic Type/assistive technology and performance remain outside this delta. The sampled200% setting is CSS text scaling. Diagnostics happy-state is not established by failed-read fixtures. Serious L13 limitation remains: no supported position-only stored-image API; reposition is coupled to upload and interrupted binaries can require deliberate reselect. Production release/migration/combinedR and both final installs remain server/owner gates.

V18 exceptions remain consequence-bearing action words and the expressly required `Exit Verse`; changed Refresh/Open buttons now use icons. Navigation rows retain labels. No new button-word exception or system was introduced.

Fresh session: [iMac context](../../../batch6/agent-context/imac.md), [index](../index.md). All relative evidence names above are under [client-review-1a41e696](evidence/client-review-1a41e696/).

MAIN UI TOUCHED: none by iMac. Only prior approved owner Q5 21 Oct, owner Q10 21 Oct and owner Q12 21 Oct are carried. NEW SYSTEM: none. No deployment, migration, release installation or owner implementation acceptance is claimed.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/client-review-1a41e696.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/client-review-1a41e696/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
