# Ink evidence supplement review — 15ed3a31

21 October 2026. Task `imac-review-slice`, execution `imac-mvhsinks-fv2r7`. Exact reviewed client **15ed3a31aa06bc039cf40b9653e7e8c34a19ccce**, delta from **de6ddf4ac4fc68603678289a747a4f399f29a4e8**, executable **9e024f68bca1e37ec993038e94343d72c63cd94e**. This is the requested documentation-only re-check; no phone work, build, install or product edit occurred.

## Verdict

**CHANGES-REQUIRED — one enlarged-text rendering defect, I6-SLICE-04.** The missing A16 evidence I6-SLICE-03 is supplied and its evidence gap is closed. The original palette repair and long-return passes remain. The new captures establish a group heading and destination card that overflow the intended inner width at200%; UnitB cannot clear the V15/D8 quality gate yet. No other actionable defect was found in this packet.

### I6-SLICE-04 — dark Content group loses its right inset at200%

**B6-1.16 / B6-1.24; D8; P2 Android component, with C source trace.** Phone/build: physical A16 SM-A166U, Android16,384×832 CSS pixels, product9e024f68 (unchanged in15ed3a31), isolated fixture APK `fbb8f731a525c54cddf5c755ae9394a3e3b85e9bfaf6e7e6b7cf58dacc62e18a`.

State: Night Margins → Menu → Content and identity, at the top of the child page, isolated200% text scale, no keyboard. Expected: the heading and destination card fit inside the group's content width with its left and right insets intact, retaining the configured font and palette. Observed: **“Publishing” consumes the right inset and nearly touches the group border; the “Publish a new work” destination card extends flush to that same border while retaining the left inset.** The enlarged group heading is also visibly larger than the page heading. This is a cramped, asymmetric card composition at200%, rather than a missing text/contrast result. The finding is loss of the inner inset; no missing glyph is established. Content below the vertical viewport and a horizontally scrolling input value are not defects here.

Decisive original capture: [Night child200% top](evidence/slice-review-15ed3a31/android-received/evidence/a16-large-text/night-content-200-top.png), SHA256 `f947e1af199e5b61d10de1d35f7d5bc9878c5d550fabaa661318adb06369fadf`. Compare [Night child100%](evidence/slice-review-15ed3a31/android-received/evidence/a16-large-text/night-content-100.png) and [cream child200%](evidence/slice-review-15ed3a31/android-received/evidence/a16-large-text/daylight-content-200-top.png).

C: [source trace](evidence/slice-review-15ed3a31/source-trace.txt) identifies `commandPanelOperationalSections.jsx:77–78`, which renders the group label as `.v-command-panel-insights-subhead`. The group is a grid with16px padding; the inherited title rule uses `--cmd-title-size` (twice body size), while the Reader phone rule constrains the page headline separately. Reader correctly projects its own UI font. These rules suggest a grid minimum-content/title-wrapping issue; the exact computed group-heading width/size is **not** in the supplied measurements, so this is a source-based diagnosis, not a measured browser reproduction. The recorded `roles` omit “Publishing controls”; the69 peer checks therefore cannot certify this heading's fit.

**Requested repair:** contain and wrap the group heading and its grid content at200% without changing the Verse font/palette or suppressing accessibility scaling. Keep the phone hierarchy coherent. Check the affected group headings and destination cards at100/200% in cream and dark on both phones, with a capture showing the complete heading and destination card inside both group insets. Add the missing heading to the width/overflow evidence. Repeat editor/keyboard checks only if the repair touches their rules; carry all unrelated passes. This is a shared-client finding for Android, not an iOS-native change or a request to broaden UnitB.

## Evidence audit and passing observations

C: fetched exact source; all50 changed files are under `docs/`. Full frontend, shared-client, Android, iOS, backend, shared and admin trees equal de6ddf4a and executable9e024f68. Both dispatch artifact hashes match. All48 received files equal exact committed bytes; all46 peer evidence hashes match. [Independent audit](evidence/slice-review-15ed3a31/independent-verification.json): **145 checks pass**. Passing receipt/data checks are separate from the visual layout defect above.

P2 Android component: all16 native captures were independently viewed alongside the110-event log. Normal and enlarged cream/dark child pages retain their own scheme; identity destinations are reachable by native scrolling. The final `*-notice-top.png` captures show the full notice after scrolling to the top. Earlier cream intermediate captures are preserved as intermediate states, not substituted for the final proof. Both editors keep the focused field above the native keyboard. The notice and entire form need not fit simultaneously above the keyboard.

| A16 palette | Child sampled contrast,100/200% | Editor sampled contrast,100/200% | Focused field bottom,100/200% | Visible region |
| --- | --- | --- | --- | --- |
| Daylight / cream | 6.83:1 | 6.34:1 | 284.44 /466.05px | 474px |
| Night / dark | 7.61:1 | 8.09:1 | 284.44 /466.17px | 474px |

I/C: contrast independently recalculated from recorded composited colors; all sampled values match. Text probe16→32px, recorded child role fonts double, pagezoom1, outer scroll0. The separate cream frame supplement confirms native keyboard358px/visible474px; the first HTML-root inset sample was empty and is not relied on. The probe uses isolated CSS `text-size-adjust`, with no system setting changes; this does not certify Android OS font-setting behavior. The iPhone200% and earlier native keyboard evidence remain the scoped evidence from the [de6ddf4a review](slice-review-de6ddf4a.md).

P2/C received preservation: account30 remains12drafts/0actions; all row hashes, journal `3ad100fcecea82067a53344afc70f6c4bfe55591dee44b1b9844ca9b7e722304` and durable-storage hashes match before/after. Restored ordinary APK receipt/pull equals `bb10c37a5b6ec8056a1321c876ed85e024f8fa145587cb19bf053bbdcd3d132b`, matching the prior reviewed artifact; signer and zero-fixture-marker scan carry by artifact equality. Final readback: ordinary origin, fixturefalse, scale override cleared, zero dialogs. Launcher, keyboard hidden, lock/forwards released. These are independently checked Android receipts, not a new pull or fresh phone-state claim by the iMac. The iPhone was untouched this turn.

## Carried scope and direction

C/P2/I: every unchanged pass from [31a7b2f3](slice-review-31a7b2f3.md) and [de6ddf4a](slice-review-de6ddf4a.md) carries by source equality: title-start reading, Focus/list return, Reader/Command NR-1 with native1a00, nested/root Back, clock-advanced long-visit Main return, stale/account/path defenses, modal isolation, safe areas, icons and last-index Exit Verse. The previous report's unverified Android200% coverage is superseded by this packet and the finding above. SR6-06 typed client messages and the Q5 Main mute checks carry; separate backend reviews and deployment gates remain separate. No real28-minute/background lifecycle, all-command, full Studio, other-layout or owner acceptance claim is added.

| Direction check | Scoped disposition |
| --- | --- |
| D1 /D2 | Identity and Verse-owned chrome carry; child/editor schemes confirmed in supplement |
| D3 | Nested/root/long return passes carry |
| D4 | Ink only; other layouts remain outside this slice |
| D5 | Cream/dark configuration and readable palettes verified through child/editor/notice |
| D6 | Read-only command navigation and prior isolated outcomes carry; no claim for every command |
| D7 | Existing projected presets only; full Studio round-trips remain pending |
| D8 | **Changes-required: I6-SLICE-04 at200% on A16** |
| D9 | No copied Aesthetic assets; unchanged principles/source |
| D10 | Only approved Main mute presentation, **owner Q5 21 Oct**, plus permitted return seam; no new delta |
| D11 | Prior accessible44pt/icon checks carry; no new worded utility exception |
| D12 | Worded Exit Verse remains last Menu entry; prior member/owner reachability scope carries |

MAIN UI TOUCHED: none authored here; reviewed product carries only approved **owner Q5 21 Oct** presentation and the permitted return seam.

VERSE DIRECTION: D2/D5 enlarged A16 palette proof advanced; D8 fails on the newly visible card-inset overflow. All other scoped passes/limits carry as above.

NEW SYSTEM: none. No new V18 exception. Exit Verse remains the standing exception.

IDs moved: B6-1.16, B6-1.24, B6-1.25, all in progress. Android receives one precise shared-client repair; server/coordinator can retain the unchanged passes. Fresh-session context: [index, iMac section](../index.md#imac), this report and [evidence README](evidence/slice-review-15ed3a31/README.md).

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/slice-review-15ed3a31.md

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/slice-review-15ed3a31/

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/index.md
