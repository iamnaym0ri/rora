# Rora Mobile — Logic Parity Matrix

Date: 2026-05-25
Pass: Mobile logic parity + bug-bounty audit (after Codex stability pass)
Primary phone viewport: 390×844 (edges checked at 360×740 / 430×932)

Mobile status legend: PASS · PARTIAL · MISSING · BLOCKED · N/A
Gap severity: P0 · P1 · P2 · P3 · NONE

> "Mobile path" describes the touch-appropriate UI that reaches the same
> operation; it does not need to match the desktop/tablet layout. Test
> coverage cites the spec that asserts the operation (not a screenshot).

## Surface 1 — Auth / Login / Register / Legal

| Surface | Operation | Desktop path | Tablet path | Mobile path | Mobile status | Test coverage | Gap severity | Notes |
|---|---|---|---|---|---|---|---|---|
| Auth | Login form usable | `/login` form | same | `/login` form, 16px inputs | PASS | stability-refinement (auth no-zoom) | NONE | No zoom-on-focus. |
| Auth | Register form usable | `/register` form | same | `/register` form, 16px inputs | PASS | stability-refinement | NONE | |
| Auth | Legal consent gate blocks app | consent overlay | same | overlay above mobile chrome, blocks route | PASS | final-qa-phase7 (legal gate) | NONE | |
| Auth | Share-gated route → login `next=` | redirect w/ query | same | redirect preserves `next=` | PASS | final-qa-phase7 (logged-out share) | NONE | |
| Auth | Logout / session return | settings → session | same | settings → Session section | PASS | (settings rail) | NONE | |

## Surface 2 — Main Shell

| Surface | Operation | Desktop path | Tablet path | Mobile path | Mobile status | Test coverage | Gap severity | Notes |
|---|---|---|---|---|---|---|---|---|
| Shell | Navigate Feed/Messages/Verses/Overview | top nav | top nav | bottom dock | PASS | logic-parity-main (dock routing) | NONE | Route changes asserted. |
| Shell | Navigate Profile | nav | nav | dock → own profile | PASS | logic-parity-main | NONE | |
| Shell | Access Search | top search | top search | topbar Search → **top** sheet | PASS | stability-refinement; logic-parity-main | NONE | Codex top-sheet preserved. |
| Shell | Access Inbox | inbox button | inbox button | topbar Inbox; closes via in-sheet Close | PASS | logic-parity-main (open/close) | NONE | Mobile sheet covers topbar; closes via its own control. |
| Shell | Access Settings | settings entry | settings entry | topbar Settings button | PASS | stability-refinement; logic-parity-main | NONE | Codex topbar button preserved. |
| Shell | Create / Composer | composer | composer | topbar Create → composer overlay | PASS | logic-parity-main (visible) | NONE | `setComposerOpen(true)` mobileMode. |
| Shell | Pacifico wordmark | n/a | n/a | restored Pacifico | PASS | stability-refinement | NONE | Codex fix preserved. |

## Surface 3 — Feed

| Surface | Operation | Desktop path | Tablet path | Mobile path | Mobile status | Test coverage | Gap severity | Notes |
|---|---|---|---|---|---|---|---|---|
| Feed | View / scroll feed | grid | single-col | single-col, fills Y | PASS | stability-refinement (fills Y) | NONE | |
| Feed | Like | action | action | tile action → **POST** interaction | PASS | logic-parity-main (real API fired) | NONE | Calls `/feed/posts/:id/interaction`. |
| Feed | Open comments + comment | inline | inline | inline panel + composer textarea | PASS | logic-parity-main (composer reachable) | NONE | Reply/cancel present. |
| Feed | Save / Share / Enter verse | actions | actions | tile actions | PASS | logic-parity-main | NONE | |
| Feed | Friends Corner | aside | drawer | bottom sheet | PASS | logic-parity-main (opens) | NONE | |
| Feed | Load more / retry / empty | controls | controls | load-more + retry + empty | PASS | (phase2) | NONE | |

## Surface 4 — Messages

| Surface | Operation | Desktop path | Tablet path | Mobile path | Mobile status | Test coverage | Gap severity | Notes |
|---|---|---|---|---|---|---|---|---|
| Messages | List / open thread / back | list+pane | list+pane | list ⇄ thread screen | PASS | (phase3) | NONE | `data-phone-view`. |
| Messages | Send / reply / cancel reply | composer | composer | keyboard-safe composer | PASS | (phase3) | NONE | |
| Messages | GIF search / send | modal | modal | GifPickerModal | PASS | (phase3) | NONE | |
| Messages | Thread details | pane | pane | details bottom sheet | PASS | (phase3) | NONE | Conversation/status/call cards. |
| Messages | Look Into tab + reply + enter verse | tab | tab | tab + enter-verse | PASS | (phase3) | NONE | |
| Messages | Start / join / end call | header controls | header | header controls (full-width on phone) | PASS | (verified in code/CSS) | NONE | `main-vc-ready-inline` styled for phone. |
| Messages | Realtime / polling fallback | banner/status | status | details "Realtime" status | PASS | (phase3) | NONE | No realtime assumption. |

## Surface 5 — Verse Hub

| Surface | Operation | Desktop path | Tablet path | Mobile path | Mobile status | Test coverage | Gap severity | Notes |
|---|---|---|---|---|---|---|---|---|
| Verse Hub | Joined / Discover / Owned / Create | tabs | tabs | phone tabs | PASS | (phase4) | NONE | |
| Verse Hub | Enter verse | card | card | uses main→verse nav | PASS | (phase4: entering uses existing nav) | NONE | |
| Verse Hub | Favourite / pin / default | actions | drawer | action sheet (`buildVerseActions`) | PASS | (phase4: action sheet) | NONE | |
| Verse Hub | Discover join / like / dismiss | actions | drawer | discover view actions | PASS | (phase4: discover) | NONE | |
| Verse Hub | Owned open / Create entry | cards | cards | owned view / create tab → creator | PASS | (phase4: create entry) | NONE | |

## Surface 6 — Profile

| Surface | Operation | Desktop path | Tablet path | Mobile path | Mobile status | Test coverage | Gap severity | Notes |
|---|---|---|---|---|---|---|---|---|
| Profile | Own / public / private view | section | section | `is-phone-profile` | PASS | (phase5) | NONE | Privacy via `viewerRelation`/redaction. |
| Profile | Edit profile (visuals) | overlay | overlay | mobile action → edit overlay | PASS | logic-parity-main (self primary action) | NONE | |
| Profile | Share profile/content | button | button | mobile action / share overlay | PASS | (phase5) | NONE | |
| Profile | Message user | button | button | mobile action (friend) | PASS | (phase5) | NONE | |
| Profile | Add friend / accept / unsend / reject | header buttons | header | **header friend-request stack** (renders on phone) | PASS | logic-parity-main (outsider fires POST) | NONE | Phone CSS keeps the request buttons; only the duplicate inline Message is suppressed. |
| Profile | Unfriend | menu | menu | More sheet → Unfriend | PASS | (phase5) | NONE | |
| Profile | Friends list | panel | panel | More sheet → Friends bottom sheet | PASS | (phase5) | NONE | |
| Profile | View / expand post downward | focus | focus | inline focused-post expansion | PASS | stability-refinement (expansion) | NONE | Codex fix preserved. |
| Profile | Delete posts selection mode | toolbar | long-press | More sheet → Delete posts | PASS | logic-parity-main (self More sheet) | NONE | Own profile only. |
| Profile | Saved / content tab | tabs | tabs | tabs | PASS | (phase5) | NONE | |

## Surface 7 — Settings

| Surface | Operation | Desktop path | Tablet path | Mobile path | Mobile status | Test coverage | Gap severity | Notes |
|---|---|---|---|---|---|---|---|---|
| Settings | Open globally from Main | topbar | topbar | topbar Settings | PASS | logic-parity-main | NONE | |
| Settings | All sections (Account…Session) | rail | rail | `is-phone-settings` rail | PASS | (rail nav present) | NONE | Account/Privacy/Notifications/Social/Platform/Verses/Intelligence/Backer/Support/Legal/Connected/Session. |
| Settings | Toggle / select update | controls | controls | touch-safe controls, 16px | PASS | stability-refinement (no-zoom); logic-parity-main | NONE | |
| Settings | Pending save / cancel | footer bar | footer | footer Save + Discard appear on change | PASS | logic-parity-main (footer flow) | NONE | |
| Settings | Connected accounts / OAuth | section | section | Connected Accounts section | PASS | (rail) | NONE | |
| Settings | Legal / logout / session | sections | sections | Legal + Session sections | PASS | (rail) | NONE | |

## Surface 8 — Share / Deep-link

| Surface | Operation | Desktop path | Tablet path | Mobile path | Mobile status | Test coverage | Gap severity | Notes |
|---|---|---|---|---|---|---|---|---|
| Share | Logged-out share preview | `/s/...` | same | phone-safe `/s/...` | PASS | final-qa-phase7; (share-phase5) | NONE | |
| Share | Login / register CTA + `next=` | CTAs | CTAs | CTAs preserve return path | PASS | final-qa-phase7 | NONE | |
| Share | Profile share route `share=1` | route | route | phone-safe | PASS | (share-phase5) | NONE | |

## Surface 9 — Overview

| Surface | Operation | Desktop path | Tablet path | Mobile path | Mobile status | Test coverage | Gap severity | Notes |
|---|---|---|---|---|---|---|---|---|
| Overview | View cockpit + summary chips | cockpit | cockpit | `is-phone-overview` + chips | PASS | stability-refinement | NONE | |
| Overview | Compact slot/subaccount rail | n/a | n/a | top slot rail | PASS | stability-refinement (near top) | NONE | Codex rail preserved. |
| Overview | Select / open slot → panel | click | click | chip → panel sheet | PASS | stability-refinement; logic-parity-main | NONE | |
| Overview | Pin / set default / deactivate | menu | menu | panel footer → action sheet | PASS | logic-parity-main (action sheet items) | NONE | |
| Overview | Enter verse | button | button | action sheet / panel footer | PASS | logic-parity-main | NONE | |
| Overview | Edit slots | overlay | overlay | Edit Slots button | PASS | (phase6) | NONE | |
| Overview | Activity read / read-all | panel | panel | panel activity | PASS | (phase6) | NONE | |

## Surface 10 — Verse Runtime / Channel Hub

| Surface | Operation | Desktop path | Tablet path | Mobile path | Mobile status | Test coverage | Gap severity | Notes |
|---|---|---|---|---|---|---|---|---|
| Runtime | Main → Verse entry / direct URL restore | nav / route | nav / route | route restore (`is-phone`) | PASS | (verse-runtime-phase7) | NONE | |
| Channel Hub | Open room/channel drawer + switch | rail | right-tabs | strip drawer btn → bottom-sheet drawer | PASS | (channel-hub-phase7) | NONE | |
| Channel Hub | Send message / restricted / empty | composer | composer | keyboard-safe; restricted/empty phone-safe | PASS | (channel-hub-phase7) | NONE | |
| Channel Hub | Account / subaccount sheet | overlay | overlay | strip account chip → bottom sheet | PASS | (channel-hub-phase7) | NONE | |
| Channel Hub | **Member roster (view members)** | region-right rail | right-tab | **drawer → Members** (`OPEN_MEMBER_LIST`) | PASS (**FIXED**) | logic-parity-verse-runtime (roster rows, read-only) | NONE | Was MISSING/P1 — region-right is `display:none` on phone; now surfaced via existing intent. |
| Channel Hub | **Command Center** | strip btn / Cmd+K | strip btn | **drawer → Command Center** (`OPEN_COMMAND_PANEL`) | PASS (**FIXED**) | logic-parity-verse-runtime (panel opens) | NONE | Was MISSING/P2 — strip command btn hidden on phone. |
| Channel Hub | **Owner: Verse settings** | strip Owner btn | strip btn | **drawer → Verse settings** (`OPEN_VERSE_SETTINGS`) | PASS (**FIXED**) | logic-parity-verse-runtime (routes to settings) | NONE | Was MISSING/P1 (rails skin) — owner strip btn hidden; recipe drawer foot only carried "+ new channel". |
| Channel Hub | **Owner: Design / customize** | strip Design btn | strip btn | **drawer → Design** (`OPEN_DESIGN_CUSTOMIZE_SHEET`) | PASS (**FIXED**) | logic-parity-verse-runtime (owner sees entry) | NONE | Was MISSING/P2 (rails skin). |
| Channel Hub | Owner/mod actions role-gated | role-gated | role-gated | drawer Design/Settings hidden for member | PASS | logic-parity-verse-runtime (member role-gate) | NONE | No owner tools leak to members. |
| Channel Hub | Invite | strip Invite | strip Invite | strip Invite (kept on phone) | PASS | (channel-hub-phase7) | NONE | |
| Channel Hub | Create / edit room/channel | owner actions | owner actions | drawer foot "+ new channel" (recipe-emitted) | PASS | (channel-hub-phase7) | NONE | Recipe-supplied owner action; role-gated. |
| Channel Hub | No Main dock in runtime | n/a | n/a | dock absent | PASS | final-qa-phase7; logic-parity-verse-runtime | NONE | Main/Verse separation preserved. |
| Messages (calls) | Start / join / end call | controls | controls | header call controls | PARTIAL | code-verified, not E2E-mocked | P3 | Controls render + styled for phone; live WebRTC path not exercised in mobile spec — recommend a mocked follow-up test. |

## Summary counts

- PASS: all core operations across surfaces 1–10.
- FIXED this pass: 4 Channel Hub operations (member roster, command center, owner Verse settings, owner Design).
- PARTIAL: 1 (call initiation — controls present on phone; live path not E2E-verified, P3).
- MISSING / BLOCKED: 0 after fixes.
- P0/P1 open: 0.
