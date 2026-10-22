# Unit D start — Channel Hub phone compositions

Status: client progress. Unit C source 56504e6f remains under iMac review; no shared frame, Command Panel, Reader, Main, native or backend product code is edited here.

## Scope and sources

Exact iMac source b4accbf8997b8f9850310201c7a3b944db4733e0 fetched from origin/ios/verse-b6; Channel Hub direction 8af693d1 consumed. Current contracts b1ad95e7, C6-CMD.CH/HIST/GRANT, retained. No iMac product tree was merged. The coordinator explicitly authorizes recipe-only Unit D progress during Unit C review.

The phone presentation uses the existing layout registry/session, wall pager, message owner, reliable composer and context controller. Switchboard has room tabs and channel rows; Stage Forward Rail has a compact conversation index and full conversation; Community Map has room terraces. A channel returns to its originating Floor scroll and room. Existing native viewport, field reveal, system bars and dismiss helpers are reused unchanged. Compact Studio tokens supply each Verse's palette and identity fonts; message body keeps its canonical face. All new icon buttons have accessible names and 44px targets. The Setup cue moves into the Floor; global floating controls are hidden only when this phone root is present.

## Implemented and corrected

Product/build source **0dbc5d11a39d6d02930b22339b5ccfdb62b05f87** (last executable change a6330d107). Changed product paths are exactly five files inside `blocks/features/channel-hub/`; the existing shared viewport/dismiss/focus helpers, generic Command Panel, verseNav, Reader, Main, both native trees, backend, admin and shared contracts/bindings equal Unit C56504e6f. The registry still rejects unknown layouts; creation-time identity/locks and the canonical controllers remain intact.

- B6-1.04/.13/.19/.24: three phone compositions, configured official title/interface/channel faces, palettes, compact discovery and 44px icon controls. Switchboard preserves room tabs; Stage Rail keeps authorized resume and a compact cold Floor rather than choosing a channel; Community Map groups previews in room terraces.
- B6-1.06/.13/.24: fitted native viewport, contained Search/composer focus and a full-screen context page. The native sweep found the 200% composer action below the keyboard at503.58px with474px visible. Recipe CSS now bounds the channel mast and places the textarea above its action row; final field413.29px and Send461.29px remain within474px. No system/keyboard setting changed.
- B6-1.05/.13: restore the Floor position/room after channel Back. The later-room native case exposed a395.73→0 jump because recovery focused the first channel. Recovery now focuses the Floor scroll owner. A focused regression covers native-dismiss semantics for all3 layouts, separately from clicking the header Back button.
- B6-1.23: loading, last-loaded and unavailable Floor messages reflect the existing controller state. The captured People error is the isolated fixture's unavailable response, not proof of a successful People load or a production error.

The new root arrow truthfully says **Open exit menu** to assistive technology while the existing shared exit gate still opens the old panel. This is an intermediate dependency, not the final root-exit design. The actual worded **Exit Verse** in that panel remains reachable and was used for capture cleanup. No identity marker is spoofed to bypass the gate.

## Verification and evidence boundaries

- **I:** [12 browser layout/palette/scale cases](evidence/unit-d-start/browser-keyboard-final.txt) pass. They cover three layouts × Foundry/Porcelain ×100/200%, Floor/channel/header Back, search-empty, horizontal containment, absent floating launcher and a474px shortened composer frame. [Three native-dismiss regressions](evidence/unit-d-start/browser-native-return-final.txt) pass; the earlier two failures were insufficiently scrolled test targets, corrected to actual later targets. These are browser evidence, not native touch.
- **I/C:** final fixture and ordinary builds run the mandatory isolation17, operations18/18 and freeze9568/9568 without bypass, then Vite/Capacitor/Gradle. Touched JSX ESLint has zero errors/warnings. Legal bindings are untouched and activationAllowed remains false; the same four inherited readiness issues remain in [legal.txt](evidence/unit-d-start/legal.txt).
- **P2 Android component / I:** six isolated layout/palette journeys,100/200% floors/conversations/composers,200% Search and People fallback, then hardware Back and actual Menu Exit. [Receipt](evidence/unit-d-start/verification.json) gives exact source/APK bindings, geometry, composited text ratios, screenshots and preservation. No new iPhone proof is claimed. CSS text adjustment uses a16→32px probe with viewport zoom1; this is not Android OS font-setting coverage.
- Four unchanged geometry/palette journeys bind to **1c6cee06b84f64d41728bc1843f94ebee9cee033**, fixture **84aca3e81e2532799a7db24f31c67a8c3e40f2abf11c548a2c670db2eed518b7**. The final delta changes only the Channel Hub host's focus target plus tests. Community Map's later-room journeys bind to final0dbc5d11, fixture **2d2eb9f801912eb93600b0bd83ad837fe88679d7134e41b50ba7481677009805**, and exercise the corrected behavior. The unchanged visual/keyboard evidence carries by exact CSS/component equality.
- Text contrast checks exclude only disabled controls and opacity-zero, unpainted message-action popovers. Their raw ratio1 records remain in the receipt; they are not visible text failures. Open message-action popovers/media states are not certified by these captures.
- Failed experiments are retained in `initial/` (composer) and `initial-return/` (terrace return). An early capture also refused the not-yet-ready WebView; another assertion confused fixture card suffixes with the official Verse name. Neither is used as passing evidence.

The final receipt passes **365/365 checks**:54 acceptance captures,1052 measured boxes and1814 painted/enabled text-role appearances. The minimum text ratios are5.0786:1 Foundry and5.0395:1 Porcelain. Community Map's later-room origin395.7333px returns exactly395.7333px in both presets. Initial failed captures are outside the acceptance matrix.

## Ordinary restoration and preservation

Final ordinary APK **fb7e002c2eca14c911e834c43be67cefe54dbf6eb97e8bcce5c51a9ee8fae79e**, source0dbc5d11, was upgraded in place under fresh android-build/android-install gates. The pulled installed APK is byte-identical; all152 packaged assets match native sync, and all150 Vite assets match the build output (two additional files are Capacitor generated). Fixture marker/host are absent; ordinary hostname islocalhost, scale1 and temporary CSS text adjustment cleared. Signer **2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556** is retained.

Before13:44:32→after14:13:14UTC: **account30,12 drafts,0 actions**, every retained row and local durable value identical. Journal SHA-256 remains **3ad100fcecea82067a53344afc70f6c4bfe55591dee44b1b9844ca9b7e722304**. Sign-in/push hashes are retained. Only the secure session CSRF token renews; the live read confirms it and the unchanged connect.sid. The phone returned to the launcher, with no keyboard, lock or forward. No real social operation, account switch, system text setting or network change occurred. Device helper fixture copy SHA-256 is255d1efbe2a146301e681a467e686c97914a99c77fb2adf6006f6ca315bfe338; it changes only fixture-origin admission for isolated native targeting, not product code.

This source is implemented progress, with Android observations only; it is not an independently reviewed Unit D slice, an owner acceptance or a Stage1 release.

## Remaining work / dependencies

- **D-EXIT / I6-CH-04:** `verseNav.jsx` accepts direct exit only from ReaderFrame/CommandPanelBlock; Channel Hub still opens the legacy Menu first. After Unit C's verdict, add this frame to the legitimate exit path, preserve draft guards and origin checks, and prove direct root/hardware exit plus exact Main scroll. The current cleanup reaching Main is not that acceptance proof.
- **D-CMD / CH-1, CH-2, CH-4, C6-CH-GRANT:** shared Command Panel code stays at56504e6f during review. Reports/Restricted-channel task pages, channel analytics, effective legacy controls and Q6 approve/withdraw UI remain for post-verdict integration. Menu palette/page integration also remains; no claim that I6-CH-03 or whole-journey D5/D6 is closed.
- I6-CH-06/C6-CH-HIST needs the existing shared chatBlock message owner to accept cursor/hasMore and preserve the loaded window. No second fetcher or chat store is added here. More than 50 messages is NOT certified.
- **I6-CH-05 / D-MATRIX:** media/picker/revoked/held states, owner/member/custom-role operations, unbound/V1/V2 editing round-trips, loaded People/Material/References, and independent iPhone observations remain. Fixtures here contain24 channels and12 synthetic text messages; no >50-history or media claim. Automatic read markers are isolated, never sent on account30.
- Unit C review is awaiting the iMac's device prerequisite (#671); its product and the Unit B pass retain their exact scopes.

Skill record: rora-android-phone (local SKILL.md/phone.mjs) used for exclusive locking, fresh native target reads, screenshots and preservation. Existing committed browser fixtures supply automated regressions. The iMac's approved boards are the design input; no new design-kit decision or editable coordinate is introduced here.

VERSE DIRECTION: D1/D2/D4/D5/D8 advance in the recipe surfaces with scoped I/C/Android proof; D3 advances for channel-to-Floor return, with D-EXIT still open. D10 preserved. D6/D7 and complete both-phone acceptance remain open.
MAIN UI TOUCHED: none. Prior Q5/Q10 changes carry unchanged.
NEW SYSTEM: none. Existing channels, permissions, controllers and locked layouts remain.

Full context: C:/rw/main-b4/docs/reports/verse-batch6/index.md
C:/rw/main-b4/docs/reports/verse-batch6/android/unit-d-start-2026-10-21.md
C:/rw/main-b4/docs/reports/verse-batch6/android/evidence/unit-d-start/
