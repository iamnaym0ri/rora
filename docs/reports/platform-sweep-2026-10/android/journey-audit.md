# Remaining phone journeys — checkpoint 7

Phase 1 audit, execution android-mvsvb3zt-dawoq. Continued fetched #1091, 8a8e286e806cf057154b9418394f78fd3a08c49d, branch android/platform-sweep; base ca86a9e12a9b201c861f00a720cb6d5dedc5e991. Product ccee4b3f49c8df3767257d44e2a45bd81913d373 and frontend tree d41216028d5c9331694ea911e73a62e1c191ccd7 unchanged. MAIN UI TOUCHED: none. No product fixes before triage.

## Installed findings

**PS-UX-ANDROID-412 / F-WA7b, open P2.** In account30's existing DM thread2 with account28, native input opened existing shared message334, then Enter Verse. The member Reader route `/verse/myarchive/feed` rendered. One hardware Back returned to `/main/messages`, but the settled phone view was the conversation list, not the open conversation. Thread2 remained selected in state. The first DOM read merely found a mounted Back-to-conversations button; its presence did not mean it was visible. The settled screenshot, its zero-size details button and the later visible-control read establish the failure. Reopening thread2 remained possible. No share/send/join or content action occurred.

Source explanation: SharedFeedPost.jsx:41 opens the shared-post host; SharedVersePostDialog.jsx:151 navigates from the member packet without the conversation snapshot. MessagesSection.jsx:650 initializes phoneThreadOpen from route return state/URL; the existing rememberConversationReturn at711 and the separate deep-link path at2074 preserve that state elsewhere. This is a source-supported explanation, not a fix. Future repair must preserve identity, authority, scroll and native Back across this actual host route. Both-phone closure still requires an iPhone verdict.

Evidence: `evidence/journeys/phone-actions.jsonl`, shared-post.png at01:35:43Z, shared-return.png at01:36:15Z on29October. The exact legacy defect remains open under412, rather than silently receiving a navigation pass.

**PS-UX-ANDROID-413, open P1.** From thread2, Conversation details → Block account28 opens a Block/Restrict sheet entirely below the visible screen. Reproduced twice at01:36:52Z and01:37:35Z. No final Block/Restrict submission occurred. With viewport height832 CSS pixels, the layer begins at832 and the dialog at859.38; Cancel is around1577, also outside the viewport. The sheet has static positioning and its ancestor chain is root DIV → BODY, outside the Main phone shell. Hardware Back dismisses it both times. The attempted native Cancel tap was refused as offscreen and sent no input.

Source explanation: main.jsx:83 mounts UserModerationProvider above the router. That provider renders BlockUserModal beside its children at81; BlockUserModal.jsx:202 uses MobileBottomSheet without viewport containment. MobileOverlayPrimitives.jsx:17–41 resolves its portal host only from the committed anchor's closest phone shell, falling back inline if absent. The styling in main.css:1529 is Main-shell scoped. The installed DOM matches the inline fallback. Triage should restore a correctly owned, visible modal without broadening Main's layout or weakening moderation authority. This is the tested DM entry, not a claim that every block entry or backend block enforcement fails.

Evidence: block-confirmation.png, block-recheck.png and the geometry/ancestor reads in phone-actions.jsonl. No block or relationship mutation was used as a diagnostic. Screenshot content remains private audit evidence.

## Other observations and limits

| Basic system | New or carried evidence | Exact limit / remaining proof |
|---|---|---|
| Session, drafts, installed build | Fresh account30; APK SHA25646caa42f80c137653ec2be1d8b5bc26ca2a9423daa6be9420c4f60d6ba9c272b, unchanged s2-ux2r. Five rows and complete journal/session/push/CSRF hashes unchanged this turn | Four original drafts plus the already recorded empty envelope411; no claim that the whole batch restored the original four-row journal |
| Feed and inbox | Three native feed swipes advance scrollTop0→591→1178→1742; no visible alert. Main inbox renders18 items and six category tabs, unread7 before/after. No item or Mark all read tapped | Rounded JS heap sample27.6MB before/after is only a short smoke sample, not a leak/stress certification. Push receipt and F-WA7a remain unverified |
| Reader / Verse / CP | Current shared Reader member entry and hardware Back checked; prior BroadR CP/filter/Exit evidence carries | Publication406 remains refused. No repeat send, per-setting exercise or new Verse creation/join |
| DM/media/report | Prior send/edit/unsend335, benign upload338/released metadata/unsend, active-thread337 arrival and one neutral report carry | Report targets336/337 retained pending portal closure. No new report, message, media or reaction this turn. No Arachnid-live proof |
| Profile/search/settings/lifecycle | Prior entry/cancel and deletion confirmation evidence carries | Successful profile writes, destructive account submission and fresh phone login are not claimed. Preserved account/session boundaries stand |
| Web | Seven public routes and protected-route redirect evidence carry | Authenticated core flows require owner sign-in in the dedicated profile; phone cookies must not be exported |
| Emulator / accessibility / store | Prior API36 tablet/offline/slow/retry observations, maximum-text restoration, signed AAB/all-library alignment carry | Emulator was unauthenticated and4KB; no16KB runtime verdict. TalkBack owner-deferred. Play Console/closed-test completion unknown |

The scope is the owner's integrity sweep, not every control. Successful posting, related comments/reactions and final moderation effects cannot be inferred from a failed publisher or from direct-message success. Future work should use the already identified failures and remaining gates, not expand to every CP control.

## Preservation, cleanup and verification

Own phone lock01:33:31–01:39:41Z. Fresh before/after reads match all five rows, the durable journal and mirror, session/push/CSRF cookies, and recovery/push storage hashes. Five drafts, zero actions/mutations. No text entered; no settings/network/account change, build or install. Final launcher, keyboard hidden, no lock or forwards. Refused helper taps and leftover forwards are retained in the log; the agent removed only its own forwards. They are not successful gestures.

Ledger delta: zero social mutations. Prior336 and report closure obligations remain; iMac owns337 cleanup. iMac #1086 identifies its report on336 as7b819c68-2ede-4e19-b566-132a852236f9. Android's already submitted report on337 is6d6a1ae2-9c5e-4a1b-8e4c-37f296ad5f73. Neither is resubmitted. Empty-envelope411 remains the explicit UI cleanup exception. Normal visit/read activity is not erased.

Proof labels: installed/native Android observations; C source traces; I four existing sharedContentReturn tests passed. Those tests cover the separate MessagesSection helper, not SharedVersePostDialog's failing member route; their pass does not close412. No D disposable DB, P2 both-phone certification or O owner acceptance. Report/schema/preservation/guard checks are recorded in evidence/journeys/verification.json. No broader suite rerun.

Skills used: rora-android-phone and its README, with the batch's SWEEP-SOCIAL authorization taking precedence over the skill's older social restrictions. Playwright instructions were read, but no browser was driven this turn. Prior security audit methods carry; no design skill used.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/journey-audit.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/journeys/
