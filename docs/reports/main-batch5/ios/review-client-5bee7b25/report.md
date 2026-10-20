# MAIN-B5 round 3 — bounded client re-review of 5bee7b25

**PASS on exact `5bee7b25893ceb6afab38d94cd7753b2b2037c8b`** (`android/main-batch5`, #533). C1 from review #531 is closed. Task `imac-review-client`, execution `imac-mvgj5b1c-e9c54`, 2026-10-20. This review covers only `3c540600df9104274fc46bc254f0ef66b1ff18dc..5bee7b25893ceb6afab38d94cd7753b2b2037c8b`; prior qualified review evidence carries for unchanged paths.

## Correction and independent checks

- Fetched the exact source from origin. Both supplied report and verification SHA256 values match; prior candidate `3c540600` is an ancestor. [Inputs and exact changed-file list](evidence/inputs.json).
- The only production change is `rora-frontend/src/main/main.css:21`: `--verse-font-aesthetics` now references `--rora-aesthetic-identity-font`. Both `.verse-font-aesthetics` and `.main-aesthetic-verse-label` therefore consume the native Playwrite IS stack. The remaining changes are fixtures and reports/ledger/index; native, backend, legal and Verse-runtime source are unchanged. [Bounded diff](evidence/source-diff.json).
- Verified the token is available in the real app: `src/main.jsx:6` imports `index.css`, whose first line imports `verses/identityFonts.css`. `index.html:22` loads the bundled font stylesheet. The correction does not depend on a fixture-only import.
- Preview-only sparkles and compiled instance overrides are unchanged. No duplicate font stack or Verse-runtime edit was introduced.
- **Independently reran the supplied browser check: 67/67 pass**, with no external requests or fixture writes. At widths 390/834/1440 it covers Aesthetic/Tech/Anime/Car card names; phone comments and detail titles; explicit null compiled-font fallbacks; the exact Aesthetic native family order; loaded bundled faces; undecorated names; and the custom Georgia override. [Raw result](evidence/browser-result.json), [runner](evidence/run-browser.mjs).
- The supplied offline evidence verifier also passes: 12 recorded baseline Aesthetic failures, 67 corrected assertions, isolated reads and matching evidence hashes. Previous 48 Node/454 browser checks were not rerun because their production paths are unchanged.
- Relay `check_go("ios-build")` allowed isolated Vite compilation. Used a clean detached B5 checkout of exact `5bee7b25`; shared dependency cache only. Own browser and Vite process closed. No phone access, native build, sync, installation, live mutation or production action occurred.

## Carried limits and release observations

This is a source-review pass, not a new device or release receipt. At the combined-R installation, observe corrected Aesthetic typography and retry Saved Reader with the API available, as the coordinator directed. Carry #531's qualified card/keyboard/Feed Reader/nested Share/chat Showcase/edge-gesture/outside observations for unchanged paths. Native star/Sent motion, broader recipe/context coverage and the physical destructive-confirmation guard remain explicit limits; new catalog/join backend behavior is still a release dependency. Owner checks remain unclaimed.

The #531 incident remains recorded: an unintended call join was left; notification/history effects were not established. All original 29 drafts plus 3 failed actions were unchanged, with one additional empty DM draft left intact (last observed **30 drafts + 3 failed actions**). No fresh phone inspection occurred in this turn and no retroactive B5-3.R.5 certification is made. The coordinator has informed the owner. Directive 50 requires fresh screen/target identification before every future tap and prohibits real-account action controls.

VERSE-LANE FILES TOUCHED: none by iMac. The candidate delta changes only Main CSS plus fixtures/docs; the existing identity token is reused read-only. Earlier declared Verse-territory changes remain unchanged.

VERSE-LANE CONTACT: none. Only B5 refs and managed review checkout used; original unrelated readiness file preserved.

Next: server may use exact `5bee7b25` at the client-review assembly gate with the existing reviewed server/iOS inputs. Release proposal, owner application, read-only deployment verification and both final same-R phone installs remain required.
