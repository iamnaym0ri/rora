# CP09 image-read truth and lifecycle action labels — 27 October 2026

One authorized `client-progress` chunk on `112bb58f0092d1f3b385f3eb8dd3d37beddaa8b0`; not a candidate or a new family round. Product and fixture build source: `741bef2a72ad8a29aad5e3dfd4817e2173afebf7`. The publication adds test clarification, evidence and this report without changing that product tree. Corrected FINAL server `5f938b1e404fe4aa74aef1602b747cb0bb70eb19` remains incorporated unchanged. Final iOS source is still awaited.

## Changes and proposed register states

- **CP09-A16-IMAGE-READ-01**, under **LG-ALL-design-01/02, UX-ALL-design-01, UX-ALL-STATE-01**: source-fixed. Appearance keeps a separate read-error state; failed reads cannot label the slots “Not set”. Slots read “Unavailable”, editing is disabled and an explicit Retry reads the same endpoint. Repeated read failures retain the notice. A failure during an open image task hides its editing workspace without deleting its selected file or operation outcome. Successful Retry restores the current image values and editing. A valid empty `showcase` object still means no image values; a missing, null, array or non-object envelope means unknown.
- **UX-ALL-LIFE-01**, related **LG-ALL-AUD-04, LG-ALL-LIFE-01, UX-ALL-LIFE-02**: source-fixed. Leave and Archive supply `confirmLabel` from their Verse requests, naming the actual Verse. The existing confirmation boundary passes the optional label to its renderer. `ConfirmDestructiveDialog.jsx` and its shared default are byte-for-byte unchanged. Restore already has a worded action and no confirmation; no new confirmation was added.
- Image task guidance distinguishes automatic checking, human review and a refused replacement. Checking/review keeps the live image until approval and says to return for status; refusal says to choose another image. Read failures offer Retry and hold editing. These are different states with different next actions.

**404 classification:** C6-S2-POS/S2-13 specifies a valid design-visual read and projected URLs, but does not define HTTP 404 as “no images”. The existing privacy contract deliberately conflates missing and unavailable resources. The client treats 404/403 as unknown/unavailable, with “may be unavailable or you may no longer have access”; it makes no existence or empty-value claim. 503, network failure and an unknown/malformed successful answer remain unknown with Retry. No contract change is assumed or requested. Server follow-up, if useful: document a design-read-specific 404 code; it is not needed for this fail-closed client behavior.

## Per-setting delta proof

S = source, F = isolated fixture, D = previously supplied disposable-DB proof, P = installed A16 native observation. C/I evidence codes accompany the source/fixture checks below; P2 identifies the severity of the image-read finding. No new production/DB/real-account mutation proof is claimed.

| Setting / register | Declaration → tier/capability → destination | Request → server authorization → persistence | Fresh read → accurate receipt → Back/re-entry | Installed delta / limit |
|---|---|---|---|---|
| Hero/background — LG-ALL-design-01, UX-ALL-design-01, CP09-A16-IMAGE-READ-01 | S existing owner Appearance → image task; no new command/capability | S/F GET `/verses/:id/design/visuals`; D DU31/31 authority/admission carried from CP05; S no write for Retry | I real callback: failed GET returns false, no inferred empty/current value; F native explicit Retry refreshes values; S independent error survives action outcomes; P slot/Back | See `cp09-images-evidence/native-failures.json`; fixture-only read failures, not an outage |
| Search image — LG-ALL-design-02, UX-ALL-STATE-01 | S same owner list → Search image task | S/F same read; D DU search proof carried; no upload in this delta | F checking/refused slot → explicit next step; F live values unchanged; P nested Back | See `native-states.json`; picker/upload/real admission processing remains outside this observation |
| Held/review/refused replacement — LG-ALL-design-01/02, LG-ALL-res-04, S4 | S existing `pending[slot].admission.state` only; owner view | F checking/refused use published server read fixtures; F human-review projection uses the published `awaiting_review` vocabulary; D prior admission proof carried | F checking vs awaiting review vs refused, with current image kept and appropriate next action; no auto-release/resend | Native captures named `checking-*`, `review-*`, `refused-*`; no real upload |
| Leave — UX-ALL-LIFE-01, LG-ALL-AUD-04 | S active member, owner hidden → membership control → confirmation | S existing Main leave API unchanged; D PW L/LF carried; P cancel sends no write | I request passes named label, host default unchanged; P Leave confirmation → Cancel retains membership page | `leave-confirm`, `leave-cancel`; prior full fixture Leave/Main/rejoin evidence from 112bb58f carries unchanged |
| Archive/Restore — LG-ALL-LIFE-01, UX-ALL-LIFE-02 | S canonical owner → Danger zone → Archive confirmation; Restore stays its existing worded action | S archive/restore endpoints unchanged; D PW L1–L7/A1–A9 carried; P cancel sends no write | I named Archive request; P Cancel returns to Danger zone; existing confirmed-save/read receipt unchanged | `archive-confirm`, `archive-cancel`; no new archive/restore write proof needed for label-only delta |

## Verification

- **I:** `node --test …/verseCommandPanel.cp09-images.test.mjs`: 13/13. On base112bb58f, 11 regressions fail and the two unchanged defaults/valid-empty checks pass. `negative-initial.txt` retains the first run: the extra failure was an overly strict null-versus-undefined assertion on the new error state, not a product failure; the assertion now accepts both no-error representations. Original failures remain available.
- **I:** CP05 family + recovery consumers: 40/40. Only changed paths and their consumers were rerun.
- **C/I:** operations isolation17, operations18/18, command freeze **9813/9813**, with no frozen entry or freeze file changed. Ordinary build repeats these gates and passes Vite, bundle guard, Capacitor and Gradle. Isolated fixture build passes separately.
- **C:** changed product-file lint: zero errors/warnings. Legal integrity passes; none of the four changed product paths has an existing legal source binding, so no unrelated binding was added/refreshed. The same four inherited readiness issues remain; `activationAllowed=false`.
- **P/F:** 36 native captures passed:21 read failure/retry/editor/Back,11 checking/review/refused/valid-empty,4 lifecycle confirmation/Cancel. Every captured request is GET; no business write was performed. These use the isolated component host, not a real upload/worker journey. Screenshots show fixture content only. Ordinary profile screenshot stays outside the repository. S4 now passes only for these observed states and next actions; the older failures remain attributed to112bb58f.
- **O:** none. No owner acceptance, independent review, complete CP09 gate, or release outcome claimed.

## Limits and preserved boundaries

TalkBack, a second device, iPhone verification of this delta, real accounts and deployed write behavior stay **UNVERIFIED**. The full CP09 inventory retains all other explicit gaps. No networking, OS text-size setting, Main UI, iOS native, backend, command freeze, production environment or data change. Default OS font is checked before/after. No real social/lifecycle/image action is used.

The ordinary APK was restored in place: `C:/rw/verse-s2-out/s2-cp09-images.apk`, SHA256 `92e288258e6b00ea8ae06543ba836d7fd817438cebd2d8f2a91022c28d518c2f`, source741bef2a, installed02:00:11local27Oct. Fixture APK SHA256 `96b6e1bf14a63f070d57b65d272a5d2ef962029005669b9623a69994b78f043a` is no longer installed. Account30, exact0-draft/0-action journal, localStorage, session and push-cookie hashes match the before state; XSRF rotated and is explicitly excluded from any all-cookie equality claim. Signing SHA2562883ac87… matches the prior build. Exact installed APK hash matches, ordinary fixture markers are absent, localhost restored, profile-menu/hardware-Back smoke passes. Font1.0 unchanged, keyboard hidden, lock/forwards null. Receipt checker passes.

The ordinary preservation helper initially refused the isolated fixture origin (“Rora WebView page not found on DevTools”); it reached no journal read or install. The same read-only helper with the existing fixture-aware phone path then recorded synthetic999072,0pending and unchanged ordinary session/push hashes before restoration. Final ordinary account30 preservation succeeded. This harness boundary is not a product failure; see `preservation-tool-boundary.txt`.

MAIN UI TOUCHED: none. VERSE DIRECTION: D3 nested Back and D12 worded action confirmations advanced only for these deltas. Schemes/layouts/shell unchanged. This copy/state chunk makes no new universal target-size claim.

Skills used (text only): Impeccable08d5b470 **clarify** changed the confirmation buttons from generic assent to named actions; **harden** separated failed/empty/held/refused image states and supplied Retry; **operate/distill/layout/typeset/craft-floor** kept the same task rows, inline notice and text hierarchy; **adapt.native/android** required native taps, hardware Back and final restoration. Vercel063bee94 / rules434b7f91 `command.md`: native button semantics, disabled editor entries and status announcements. Artifacts: four product diffs, callback/host tests and A16 captures. The rora-android-phone skill supplies the lock, fresh target location and preservation method. No kit launcher/installer/hooks used.

CONTEXT FILE: docs/batch6/agent-context/android.md at publication source.

C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp09-images.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp09-images-evidence/
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp09-a16-proof-table.md
