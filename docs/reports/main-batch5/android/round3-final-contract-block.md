# MAIN-B5 round 3: catalog preview and final client corrections

Task `android-incorporate-server`, execution `android-mvgf1mee-t1aiq`, 2026-10-20.

**Shared implementation committed; mobile build blocked by the incoming server source binding. No installation or new physical UI verification occurred.** This is a contract correction request, not a client candidate or an install receipt.

- Input: server-source `d04f0099b67388c8c0537328a1846e66ff11bb7e`, relay #515.
- Exact input fetched from the B5 remote and merged as `48571501686ccd503f07aeaf78070ef7d5f2e736`.
- New application source: `f64ac626b556ea7d7524ce14ff3a4f716de0d79a`.
- Earlier server `e29dfcce` and iOS findings `795bfbe4` remain ancestors. Server review #510 on e29 is carried; no review of d04 or this client delta is claimed.
- [Structured verification](round3-final-evidence/verification.json), [build failure](round3-final-evidence/build-failure.txt), [runnable evidence verifier](round3-final-evidence/verify-evidence.py).

## Server correction required before the next build

The guarded mobile build fails before transforming any module:

```text
[coordinated-legal-release-check] Legal artifact integrity failed:
- source_mismatch:backend-logic/verseArch/verseService.js
```

At exact d04, `shared/legal/release.json` still records this file's SHA256 as:

```text
176fc094bfe0ccf272f914094c6653d55d1de8e455b7544dbff9961a8418593b
```

The canonical Git blob at d04, and the local file, both hash to:

```text
adb937b307f8abfbe8128e690b0c1d613c8161297aef5da92d9c55aa511c6137
```

This is not Windows newline conversion. The server's catalog-preview edit changed an already-bound backend file without refreshing its binding. Android's role permits updating client bindings only, so the backend binding was not changed here. The single changed client binding, `VersesSection.jsx`, was refreshed; `activation=false` remains.

**Requested server action:** refresh the backend file's source binding using its canonical bytes, run the legal integrity check, and publish a new server-source. Do not change production or enable legal activation. The four inherited readiness issues remain distinct from this new source mismatch.

An early `client-build-check` gate was denied because this task allows `android-build`; no build ran under that denial. The proper `android-build` gate then passed, including a fresh GO before the mobile build. Command-panel checks passed 18/18 and the frozen matrix passed 9526/9526. Vite then stopped on the source mismatch. Capacitor sync, Gradle and installation did not run. No guard was bypassed.

## Implemented changes

| ID | Change and evidence |
| --- | --- |
| B5-3.04.2 | `VersePreviewPage.jsx` consumes `access: "catalog"` and `viewer.joinState`. Card identity and description render normally. Catalog previews omit stats, fabricated zero counts, product posture and product navigation. Join/Request to join/Request sent/locked/development labels retain the existing reliable request handling. A failed join-state refresh falls back to the preview's authoritative seed. Existing full member/Aesthetic previews remain covered. |
| B5-3.06.1 | Generic phone `MainSurfaceModal` now uses the shared anchored-keyboard hook. Its phone host escapes section paint/transform containment through `MobileOverlayLayer`, including Settings. The overlay keeps its resting layout height and black background to the screen bottom; only the active field moves above the keyboard. The hook captures the settled sheet size on focus, restores previous fields when focus changes, and restores their styles when the keyboard closes. Border-box sizing prevents a border-width overflow. |
| B5-3.08.1 | The shared page-back gate accepts the inset page's left gutter when the touch target is the page's ancestor, within the page's vertical bounds and the existing left-edge range. Sibling controls, nonedge starts, points outside page bounds, open overlays and sideways content retain their protections. Website browser-edge ownership is unchanged. |
| B5-3.02.2 | Motion sampling found that unfavouriting snapped to plain when favourites reordered the card list. `VerseFavouriteIcon.jsx` starts a 340 ms Web Animation after the DOM move, for both directions, in phone cards and the two larger-layout favourite controls. Reduced motion skips animation. Initial rendering does not animate. |
| B5-3.09.1 | Larger-layout regression coverage now exercises preview states, card descriptions/native names/actions, scarlet hearts, share eligibility/cap/Sent, actual open renderers, nested shares and outside closing. Phone card layout remains phone-only. |
| B5-3.P.1 | RAF fixture samples establish intermediate star-fill states in both directions and stable Send-island height through Send → Sent → Send. This is browser evidence, not native frame-time certification. |

The half-overlay inventory is now: ShareSheetModal for post/Verse/profile sharing; MobileBottomSheet for comments and its other field-bearing sheets; MainSurfaceModal for support forms and generic Main/Settings fields. All three use `useAnchoredSheetKeyboard`. Centre report/composer dialogs and full pages retain their own layouts; horizontal page-back gestures are not added to half sheets.

## Verification

All browser mutations use isolated fixture transports. No browser fixture accesses a real account or sends a live action.

| Probe | Result |
| --- | --- |
| [Catalog, generic keyboard and gutter](round3-final-evidence/browser-check.js) | **93 assertions passed**. Catalog states at 390/834/1440; no forbidden product/stats panels; status-refresh failure fallback; contained modal host; frozen surface/background; active-field switching and restoration; native-mode synthetic long/short/fast-flick gutter cases and rejection boundaries. |
| Existing preview/inbox probe | **112 assertions passed**, rerun. [Results](round3-final-evidence/contracts-regression-results.json); probe remains in [unit 3](round3-contracts-evidence/). |
| Existing overlay/renderer probe | **74 assertions passed**, rerun. [Results](round3-final-evidence/overlays-regression-results.json); probe remains in [unit 2](round3-overlays-evidence/). |
| [Larger layouts](round3-final-evidence/larger-layout-check.js) | **106 assertions passed** at 834/1440. Post/Verse/profile share, non-friend eligibility, refused rows, ten cap/exact refusal, Sent restoration; five recipe families through the common Feed/DM open renderer; Reader child above parent and child-only Escape; Saved and outside-dismiss boundaries. |
| [Cards](round3-final-evidence/cards-check.js) | **46 assertions passed** across 360/390/900/1440: card anchoring, copy, names, controls, scarlet heart, favourite toast and member/nonmember labels. |
| [Motion and Settings](round3-final-evidence/motion-check.js) | **12 assertions passed**: Settings portal and keyboard geometry; intermediate star fills in both directions, final colours, silent unfavourite, reduced-motion result; Sent returns to Send with unchanged island height and at most one CSS pixel of position adjustment. |
| Focused ESLint | **Zero errors**, four fixture fast-refresh warnings. |
| Git whitespace | `git diff --check` passed. |
| Mobile build | **Failed before bundling** on the incoming backend source binding; exact evidence above. No APK success claimed. |

Total: **443 browser assertions**. The final 93-assertion and motion runs include the final source corrections. The other regressions cover unchanged components or dimensions. The initial Send motion probe inadvertently sampled Playwright scrolling an offscreen button into view; the final probe first scrolls it into view and measures the island rather than the button's press feedback.

The browser gutter test explicitly enables native mode only in the fixture. It is not physical touch evidence. No synthetic result is reported as Samsung or iPhone verification.

## Preservation and delivery limits

The phone was freshly observed awake, unlocked, Rora foreground, keyboard closed, with no existing debugging forward. The exclusive lock was held during read-only preservation checks and released at the end.

- Installed APK before work: `66fa0892d53a53981f42e20e3eb6b903f5d4c4abfcad5098b384ec1bab83c329`, matching expected dev `9ef9345f4`.
- [Before](round3-final-evidence/before.json) and [final](round3-final-evidence/final.json): account **30**, **12 identical draft rows**, **zero actions**; full journal hash `6bbde2451c2b1331d836924376edffbb232cd3219054f8eb0af253db227e022a`; aggregate cookie hash unchanged.
- No native taps, typing, social writes, installation, logout, switch, data clear or production change occurred this turn.
- Final `/main/verses`, keyboard closed, no lock or temporary forward. Own fixture browser and Vite server were stopped. Existing untracked `output/` and `.playwright-cli/` work was preserved.

The latest source is **not installed**. Physical generic-form keyboard, corrected outer-gutter swipe, page variants/fast flicks, remaining post-family checks and native star/Sent motion remain. Prior Samsung Share/Comments, DM and Reader observations retain their original dev-source labels. The newer catalog backend is not deployed, so the old production Anime 404 is not claimed resolved on the phone.

After the server binding correction: merge the exact source, rebuild under GO, install in place with fresh preservation, perform those read-only physical checks, and publish the client candidate. Independent iPhone/client review and the combined-R release/install chain remain. Owner checks carried from round 2 remain unchanged; no owner acceptance is claimed.

## Coexistence

VERSE-LANE FILES TOUCHED: no new Android-authored Verse-territory edits. Main entry point `rora-frontend/src/main/sections/VersesSection.jsx` — B5-3.02.2, replace three Star renderings with the shared reorder-safe icon. Incoming server d04 carries `backend-logic/verseArch/verseService.js` — B5-3.04.2, catalog-preview fallback; Android did not author or alter it. Earlier declared recipe-icon/heart files remain unchanged, recorded in the unit-2 and unit-3 reports.

VERSE-LANE CONTACT: none. Only B5 sources and the managed worktree were used. The expected previous B5 APK remains installed. No Verse branch, worktree or session was used.
