# Rora Main coverage ledger (A16 and iPhone), draft for Main baseline M — 2026-10-05

Built from the **shipped** Main surface in source (`rora-frontend/src` at `afab5962`: `main.jsx` routes, `MainShell.jsx`
dock/top bar/menu, the five sections, settings registry, composer, messages, inbox, platform/native modules,
`vite.mobile.config.mjs` flags), then each row filled with the best existing evidence. Nothing new was run for this
ledger. A large unit count is not device coverage: unit/fixture results are labelled as such and never counted as a
device PASS.

> **Update 2026-10-05 22:45Z (C3 `ff8380da`, pr-6 on the A16; report `phase8b-product-readiness-android-2026-10-05.md`).** Supersedes the rows and the 19:10Z block where they differ:
> - **Owner decision (2026-10-05): Main has no tweets or posts.** C8/C11/C12 rows about the Main composer, Main post delete and second-viewer Main posts are **retired**, not open: every Create entry is removed (`7c71eb67`); the Main posts surface, built and passed live first (held create 201 `in_review` with the composer's wording; durable listing after restart; delete), is reverted (`53803f26`). Log out is removed from the phone menu (owner); Settings keeps it.
> - **D12 (inbox):** v2 client live (`b864faaa`, `d9f954a1` per contract r2): open sends no POST; identity, protected pictures, unavailable accounts, Load more through opaque cursors PASS (live); Mark read / Dismiss / Mark all read / tap-ack request shapes and the expired-token no-resend path PASS (harness actions). Live traffic rows (1/2/10 → 9+, realtime, live read/dismiss/read-all, read elsewhere, token expiry, account switch) wait for W-A/W-S.
> - **F7 (history):** the participant-profile round-trip keeps all pages and the reading position: FAIL on pr-1, PASS on pr-2 (`84193268`).
> - **L3 (accessibility):** text-scale mark, no clipping at font 1.0/1.3/2.0, Reduce Motion fades PASS on pr-4 (`20480424`); Command Panel launcher click PASS on pr-2 (`bc1d372e`); real TalkBack in W-M.
> - **N-back (new row):** Android Back inside a self-Verse minimized Rora: FAIL on pr-5, PASS on pr-6 (`ff8380da`).
>
> **Update 2026-10-05 19:10Z (B-next `a8bda457`, mc-n1 on the A16; follow-up report `phase8b-main-acceptance-android-followup-2026-10-05.md`).** Rows below keep their original text; these supersede them where they differ:
> - **C8/C11 (Main composer, delete own content):** Create on Main reachable on phones (S1, `6397f654`); a Private tweet published live; author Delete from the composer's "Posted to Main" panel PASS (live, real taps), error path PASS (harness failure, live retry). **Gap:** Main posts appear nowhere after publishing (Feed = joined Verses, profile = Verse library): product decision with the coordinator.
> - **C12 (edit/create feedback):** held/refused screens PASS (harness answers, mc-b1); held Main create built (`14c6cb58`), DEPENDENCY HOLD on S-next; live held edit DEPENDENCY HOLD on F1.
> - **D12 (inbox):** section swipes, tabs and rows PASS on the A16 (mc-n1, real touch); identity and one-row-per-conversation DEPENDENCY HOLD on the server (data gap at the DM producer; contract proposal in the follow-up evidence).
> - **F7 (Load older):** PASS on the A16 (mc-b1, reads only: since loads, older page, reconnect reread of 80); beyond the 200 cap unit-proven (`c05bb6c8`); peer/own-send races in W-A.
> - **F14/F15 (attachments):** types aligned per surface with the server (`b1b64112`), unit-proven; device check of the chooser in W-A.
> - **A7 (logout):** PASS on the A16 side (mc-b2, 17:43Z); server correlation requested.
> - **S3 (Block/Report from a profile):** Block PASS (live), Unblock from Verse Settings PASS, blocked-profile view with Unblock PASS (mc-n1, real taps); Report open/cancel PASS; submission in W-M with the server's moderator.
> - **L3 (larger text, reduced motion):** Reduce Motion fades and larger-text marker PASS on the A16 (mc-n1); iPhone Dynamic Type needs the iMac's native bridge (shared hook `rora:text-scale`).
> - **J2 (camera permission):** PASS (mc-b2), carried.

**Statuses:** PASS · FAIL · NOT RUN · DEP HOLD (= DEPENDENCY HOLD) · PLAT LIMIT (= PLATFORM LIMIT, evidenced) · n/a.

**Corrections applied (brief §3, coordinator, 2026-10-05; they supersede the phone and server reports):**
1. **D3 same-account scope PASSED** (window 00:09–00:24:30Z Oct 4): D3-a msg 213 / event 1811 reached both phones;
   A16-only logout detached the A16 at 00:14:07Z; D3-b msg 214 / event 1812 reached the iPhone only (NSE display
   00:22:08.3Z, avatar 00:22:09.6Z, both 200; Apple's response timed out, which the server first misread as
   undelivered). Extra msg 215 / event 1813 had no NSE activity and was lost (stale APNs connection, since fixed).
   The "pending/not delivered" readings in R3A §6.6, R3I §11 and TT §3.3 are superseded. No D3 redo.
2. **G8 correlation answered:** event 1799 = message 201, FCM-accepted 20:46:52.460Z Oct 3, display/avatar lookups after.
3. **`changed` deliberately absent:** the read answer does not return it; the safe extra reread stays (no echo protocol for M).
4. **APNs stale-connection fix has live evidence** (06:44:20Z Oct 4 send accepted first attempt after >2 h idle). It does
   **not** prove first-alert sound or lock-screen wake.
5. Server cursor and account-switch changes are deployed (235840be, live 04:29Z Oct 4): any server-touching proof
   before that time ran on the pre-deploy backend.

**Evidence keys.** R3A = `docs/reports/phase8b-round3-android-convergence-and-device-tests-2026-10-03.md` (+`-evidence/`);
R2A = `phase8b-round2-android-closure-2026-10-03.md` (+`-evidence/`); ADT = `mobile-phase-08b-android-device-testing.md`
(+`-evidence/`); R3I = `phase8b-round3-ios-convergence-and-device-tests-2026-10-03.md` (R3I-led = its evidence `ledger.md`);
R2I = `phase8b-round2-ios-closure-2026-10-03.md`; IPX = `mobile-phase-08b-ios-parity-and-notifications-2026-10-02.md`
(§4 table, §8 IP01–IP17); TT = `phase8b-round3-tri-track-status-imac-2026-10-04.md`; SF = server
`phase8b-followup-server-2026-10-03.md` (§9 = its phone retests); K = `docs/mobile/phase8b-notification-contract-v2.md` §10;
P6 = `docs/mobile/phase6-surface-matrix.md`. All under `docs/reports/` unless shown.

**Builds referenced.** A16: `69939a05` = installed now (APK `205b2cbb…10e8`, debug signer, 1.0.0 (2)); `9cecb964` (A2/C2);
`b56eb442` (window A); `581441ad` (round 2 final, APK `085ba412…`); `8d4c7aca`, `b6a3fa75`, `9431a163`, `5a1368b5`
(ADT §6.9–6.14); rel2 = release build 2 upload-signed `0fa6459a…` (ADT §6.3–6.5). iPhone: installed now = **r3g recorder
build** of `36adbe98` (diagnostic, not clean); last clean = `ee95cb76` (20:20Z Oct 3); harness builds r3b `5a67ed43`,
r3c2 `080eba18` (= `9e133280` app), r3d `e2a67c00`; round 1/2 `7dec8bd5`, `cf0a90fb`, IPX builds.

**Who:** L = A16 lead alone · O = owner hands-on (unlock, gesture, credential, approval) · P2 = second controlled
participant sends/observes (iPhone acct 28 or website) · F = controlled fixture account/content (acct 54 to verify, or
disposable; never the principal accounts for destructive paths) · S = server action, correlation or pending checkpoint S ·
iM = iMac runs it on the iPhone.

**Rerun:** A2.1 = lost-response reconciliation (send path) · A2.2 = "Load older"/pagination (`loadThread`) · A2.3 = edit
feedback · DEP = server deploy 235840be (transactional logout/session revoke, binding confirmation + account replacement,
since cursor + commit order, edit gate) · S = pending checkpoint S (others' read positions removed, portal Clear/Restore
race, recipe-metadata screening) · M = proof on an older source; reconfirm on M · CLEAN = iPhone proof on a harness/recorder
build; repeat on the clean baseline · — = not affected.

---

## A. Login, session and account transitions

| # | Row (source) | A16 | A16 proof | iPhone | iPhone proof | Rerun | Who |
|---|---|---|---|---|---|---|---|
| A1 | Password login; keyboard Go submits; no Log in/Explore switch in the app (`pages/Login.jsx`) | PASS | R2A §6 (`581441ad`, 1.5–1.6 s); ADT §6.13 `140cc588`; D3 sign-ins on `69939a05` | PASS | IPX §4 (owner, `7dec8bd5`); D3 sign-ins | M (spot) | L |
| A2 | OAuth sign-in/sign-up via system browser (Google, Discord; Apple off by `VITE_AUTH_APPLE_ENABLED`) (`platform/mobileOAuth.js`) | NOT RUN | R2A §6 (no OAuth credentials) | NOT RUN | — | — | O |
| A3 | Session survives warm resume, process death, force-stop | PASS | ADT §6.3 (rel2) | PASS | R3I §4 D1 cold (r3b harness) | — | L |
| A4 | Idle expiry 440 → login, notification state kept | PASS | R2A `auth-boundary.json`; R3A §2 `r5-auth-boundary-end-to-end.json` | PASS | R3I §4 D1 440 (r3b harness) | — | L |
| A5 | Unexplained 401 → binding status asked, only `revoked` clears | PASS | R3A §2 (r5 e2e) | PASS | R3I §4 D1 401 (harness) | — | L |
| A6 | Transient offline: no sign-out, no banner, `/me` on reconnect | PASS (WebView emulation) | R2A §2 (`97680afd` check) | PASS (simulated) / real NOT RUN | IPX §4 B1 (simulated); real offline = owner | — | L / O |
| A7 | Menu "Log out": clears this phone's notifications, credential, binding; other installation of the same account keeps receiving | PASS | D3 attempt 4 (`69939a05`, 00:14:05Z, R3A §6.6 + BR §3.1); C4 ADT §6.14 | PASS | D3 (BR §3.1); IPX IP12 badge cleared | **DEP** (server now revokes inside the session-delete transaction; brief: targeted post-deploy regression) | L + P2 + S |
| A8 | Same account on two phones (D3) | **PASS** | BR §3.1 (server correlation) | **PASS** | BR §3.1 (NSE fetch 00:22:08Z) | no redo (only A7's targeted regression) | — |
| A9 | "End this session" (website/Settings → Sessions) stops only that phone; real `revoked` binding | NOT RUN | server live-checked on acct 78 only (SF §7) | NOT RUN | TT §3.2 | DEP | O + S (+ iM) |
| A10 | Account replacement after a mere session end: other account signs in → 201, phone moves, old credential revoked, old queued push dropped; old account's DM reaches nothing on this phone | NOT RUN | SF §3.6 procedure; authorized (brief §4), needs the identified test-device session id + sign-in for the second account | NOT RUN | — | DEP | O + S |
| A11 | Different-account switch via logout → login | DEP HOLD | R2A §6 | NOT RUN | — | DEP | O |
| A12 | Stale notification tap after logout fails closed | PASS | ADT §6.14 C4 (`8d4c7aca`) | NOT RUN (related: stale v2 removed by the sweep after a clear, device-local PASS) | R2I §5 | — | L / iM |
| A13 | Sessions & Password section: list/end sessions, change password (`settings/components/SettingsSessionSection.jsx`) | NOT RUN | — | NOT RUN | — | — | F (password change detaches every device) |
| A14 | Account lifecycle: deactivate, time away, force deactivate, Verse ownership handover, delete (password + email code), pending-deletion recovery screen (`SettingsDangerZone.jsx`, `Auth.jsx:406`) | NOT RUN | — | NOT RUN | — | — | F (disposable only; keep server's deletion-worker proof) |
| A15 | Under-18 account behaviour (acct 78 is 16–17; never made adult) | NOT RUN | no accessible underage login on phones | NOT RUN | — | — | F + S |

## B. Legal, onboarding, start

| # | Row | A16 | A16 proof | iPhone | iPhone proof | Rerun | Who |
|---|---|---|---|---|---|---|---|
| B1 | Legal consent gate (`/rora/main/legal/consent-status` → accept, `Auth.jsx:346-379`) | NOT RUN | owner accounts already accepted | NOT RUN | — | only if legal flow changes ("where affected") | F |
| B2 | Birthday gate, signup eligibility, Register / RegisterComplete, Forgot password | NOT RUN | — | NOT RUN | — | not affected this round | F |
| B3 | Public legal pages in-app: `/terms`, `/privacy`, `/legal/history`, `/legal/upcoming`, `/child-safety`, `/delete-account`, `/contact`, `/appeal` | NOT RUN | — | NOT RUN | — | — | L |
| B4 | Start screen only on a cold open; launch hand-over without a black frame; spinner for in-app waits | PASS | ADT §6.7/§6.9 (`5a1368b5`); note C2 cold *tap* showed 1.1 s black before the launch screen (R3A §6.4) | PASS | R3I §5 start screen 272–300 ms (harness); `b1abb978` | — | L |
| B5 | First-run tour (`/app` → Verse Hub + TutorialHost), menu "Take the tour", first-steps checklist | NOT RUN | accounts past first run | NOT RUN | — | — | L |
| B6 | App icon on the home screen in person | NOT RUN (drawer PASS) | ADT §6.10 drawer | NOT RUN | — | — | O |

## C. Feed, Main composer, post/edit/delete/review

| # | Row | A16 | A16 proof | iPhone | iPhone proof | Rerun | Who |
|---|---|---|---|---|---|---|---|
| C1 | Joined Verse Feed: `Rora.JoinedFeed`, Friends button + Friends Corner sheet | PASS | ADT §6.10 (`9431a163`) | PASS | IPX §4 (`5fca0c93`) | — | L |
| C2 | Feed card families (Aesthetic post/media, Tech, Reader, Showcase, Atlas, Discovery Loop, generic/fallback, skinned fallback, moderated) | partial PASS (aesthetic; generic card like/comment probe) | ADT §6.10–6.11; R3A `a11y-generic-card-probe.json` | partial PASS (generic fix, recipe comment names) | R3I §5 (`c3743048`, r3d harness) | — | L + F (needs content per family) |
| C3 | Like / unlike a post | NOT RUN (request blocked at DevTools by design) | R3A §9 | NOT RUN (would notify) | R3I §5 | — | L + F |
| C4 | Comments sheet above the dock, named dialog, Back closes it | PASS | ADT §6.11 `2d902fc6`; R3A §6.2 (`9cecb964`) | PASS (open/closed; mid-animation owner glance pending) | R3I §5 (r3c2) | — | L |
| C5 | Comment create / reply / edit / delete (reliable comment, RecoveryActions) | NOT RUN | P6: browser proof only | NOT RUN | — | — | L + F |
| C6 | Post `…` menu: Save/Unsave, Report | menu PASS; Save NOT RUN; Report NOT RUN | ADT §6.10 | NOT RUN | — | — | L + F / S (report) |
| C7 | Moderated-content card, "Appeal this decision" | NOT RUN | — | NOT RUN | — | — | F + S |
| C8 | Main composer "Create on Main": tweet (≤280 + attachments) and post (1–6 media, 8 MiB; jpeg/png/webp/gif/mp4/webm); compose/edit/publish steps, image editor, video trim, text overlay, hashtags, mentions (`main/composer/*`) | NOT RUN | P6: browser proof only | NOT RUN | — | — | L (narrowest audience, `[8B test]`, delete) or F |
| C9 | Composer publish settings: visibility, reply permissions, likes/comments toggle, "Mark as sensitive"; second-viewer restriction checks | NOT RUN | ADT §7 "sensitive post" open | NOT RUN | R2I "Moderation: sensitive post NOT RUN" | — | L + P2 + F (minor/anonymous viewer) + S |
| C10 | Composer durability: draft restore, lost-response receipt, staged upload, background upload/retry (`UploadProgressModal`) | NOT RUN | P6 browser proof only | NOT RUN | — | — | L |
| C11 | Delete own content (Profile "Delete content"/"Delete posts", Undo) | NOT RUN | — | NOT RUN | — | — | L (own `[8B test]` post) |
| C12 | **Edit outcome feedback**: accepted-visible vs accepted-held (`review.status = in_review` → "Your edit is in review") vs refused (422 `content_refused`, text kept). Consumers: Verse post edits via `/verses/aesthetic/posts/update` (Aesthetic Phone, Atlas, Discovery Loop, `verseNav.jsx:5123`) and Reader `PATCH …/reader/works/:id`. **Main has no post-edit route** (server E5) | **FAIL (known gap; source + server report, not device-observed)** — client says "Changes saved." | SF §5.1/§8; `useReaderRuntime.js:573` | NOT RUN — same shared code (expected to fail until A2.3) | — | **A2.3** | L |
| C13 | Edit gate end to end (SF §9.3): caption-only edit → saved, hidden from others ~1–2 min until scan; picture replacement same; pin/visibility → no hide; seen from both phones | NOT RUN | — | NOT RUN | — | **A2.3 + DEP + S** (portal race) | L + F (acct 54 `[8B test]` post) + P2 viewer + designated moderator (S) |
| C14 | Share sheet: Rora sheet → "Share with another app" → OS sheet → Back | PASS | R2A `media-pickers-share.json` (`581441ad`) | NOT RUN | — | — | L |
| C15 | Share to a friend / "Send in Rora" (DMs a post) | NOT RUN | — | NOT RUN | — | — | L + P2 (recipient) |

## D. Profiles and Main tabs

| # | Row | A16 | A16 proof | iPhone | iPhone proof | Rerun | Who |
|---|---|---|---|---|---|---|---|
| D1 | Own profile at once (remembered), buttons/stats fit, sticky header, stream height | PASS | ADT §6.10, §6.12, §6.13 `33e386db` | PASS | IPX §4 / R2I parity (round 1) | — | L |
| D2 | Other profile from search, friends, DM header; private → limited profile; unknown → "Profile not found" | PASS | ADT §6.9; R2A links | PASS | R3I §5 | — | L |
| D3 | Back from a DM's profile → same conversation and position (button, gesture, system Back) | PASS | R2A §4 (`e5ee0088`, gesture) | PASS | R3I §5 (r3c2) | A2.1/A2.2 touch Messages: spot-check | L |
| D4 | Edit profile: avatar, banner, page background upload | NOT RUN | — | NOT RUN | — | — | F |
| D5 | Friend request add / requested / accept / reject / unsend; Friends sheet; remove friend | layout PASS; states NOT RUN | ADT §6.10 | NOT RUN | — | — | F (no relationship changes on principal accounts without restore) |
| D6 | Verses ↔ Saved tabs; Saved cards fit; Saved item focus overlay (+ its reliable comment) | PASS (overlay comment NOT RUN) | ADT §6.13 `4ba826c0`, `5b74a6ac` | PASS (comment NOT RUN) | IPX §4 (`21c55617`) | — | L |
| D7 | Profile activity (Verse / Friends / Connector activity) under privacy settings, seen by a second viewer | NOT RUN | — | NOT RUN | — | — | P2 |
| D8 | Profile Verse post card header and owner `…` | PASS (stand-in for `…`) | ADT §6.12 | NOT RUN | — | — | L |
| D9 | Overview: rail/carousel, panel open/expand/close, unread untinted | PASS | ADT §6.10 | PASS (owner, round 1) | IPX §4 "not re-run" note | — | L |
| D10 | Overview subaccount actions: Open panel, Enter verse, Set as default, Pin/Unpin, **Deactivate** (`OverviewSection.jsx:4101-4105`) | NOT RUN | — | NOT RUN | — | — | L (restorable ones) + F (deactivate) |
| D11 | Verse Hub: Joined/Library/Owned tabs, swipes, Library filter, title | PASS | ADT §6.9 (R4 fix) | PASS (round 1) | R2I parity | — | L |
| D12 | Inbox overlay: filters, refresh, load more, mark read, dismiss, mark all read; actions (friend request, Verse invite, join request) | names PASS; actions NOT RUN | R2A a11y names | name PASS ("Open inbox, 2 unread"); actions NOT RUN | R3I-led r3c | — | L + P2/F |
| D13 | Search: users (incl. private) → profile; Verses search; recent searches | users PASS; rest NOT RUN | ADT §6.9 | NOT RUN | — | — | L |

## E. Settings and menus

| # | Row | A16 | A16 proof | iPhone | iPhone proof | Rerun | Who |
|---|---|---|---|---|---|---|---|
| E1 | Settings phone layout: list ↔ section, Back, names; Rora dropdown (`NativeSelectMenu`) | PASS | ADT §6.9 (R2, `16e213fd`); R2A names | PASS (round 1) | R2I parity | — | L |
| E2 | Phone Notifications switch; permission deny → grant; "Open phone settings" | PASS | ADT §6.4 D1; R2A `de86d8c9` (`permission-settings-return.txt`) | NOT RUN | — | — | L / iM + O |
| E3 | Appearance theme (System/Light/Dark) switch | NOT RUN | — | NOT RUN | — | — | L (restore Dark) |
| E4 | Privacy and notification-preference changes (enforced; second-viewer check) | NOT RUN | — | NOT RUN | — | — | F + P2 |
| E5 | Username / email change; display name | NOT RUN | — | NOT RUN | — | — | F |
| E6 | Connected accounts: native OAuth link via system browser, Discord import | NOT RUN | — | NOT RUN | — | — | O |
| E7 | Support: Send feedback, Report a bug panels (menu + Settings) | NOT RUN | — | NOT RUN | — | — | L (would create a support record: ask) |
| E8 | Verse Settings drawer/page: default Verse, pin to quick access | NOT RUN | — | NOT RUN | — | — | L (restorable) |
| E9 | Diagnostic-only controls absent: `NativeTrialControls` needs `VITE_MOBILE_PUSH_PROOF=1`; realtime label needs `VITE_MAIN_MESSAGES_SHOW_REALTIME_LABEL=1` | see O1 | — | see O1 | — | M | L / iM |

## F. Messages (Main DMs and Look Into)

| # | Row | A16 | A16 proof | iPhone | iPhone proof | Rerun | Who |
|---|---|---|---|---|---|---|---|
| F1 | List: unread rows, open at newest, jump button; full-screen DM (top bar hidden) | PASS | ADT §6.13 `740db7db`; ADT §6.4 D2; R3A §6.4 | PASS | IPX §4 (`5fca0c93`) | — | L |
| F2 | Opening a conversation: loading, then messages (never "No messages yet." first) | PASS (0/3 flashes) | R3A §6.5 (`69939a05`, `no-messages-flash-after-69939a05.json`) | NOT RUN (fix merged in `36adbe98`) | — | **A2.2** (touches `loadThread`) | L / iM |
| F3 | Send: greyed then confirmed, composer free, burst order, one copy on the server | PASS | ADT §6.13; window A cues (`b56eb442`) | PASS | IPX IP05 (own sends, one POST) | **A2.1** | L (+P2 as passive recipient) |
| F4 | **Lost response** (answer dropped after 201): one stored message and **one** visible bubble; cases: dropped response, fetched-before-response, retry after lost answer, late answer, attachment, navigate away/back | **FAIL** (2.2 s duplicate, device) | R3A §6.3 (`b56eb442`, window A step 2); SF §4.3 repro | NOT RUN — same shared code (expected to fail until A2.1) | — | **A2.1** | L (DevTools interception; recipient acct 28) |
| F5 | Two rapid identical sends stay two messages (no body/time dedupe) | NOT RUN | — | NOT RUN | — | **A2.1** | L |
| F6 | Retry policy: reset then refusal; 429 (20 s, same key); 401 stop; offline 43 s → "Not confirmed · Tap to retry"; refusal → "Not sent" | PASS | ADT §6.14 A1 (`8d4c7aca`) | PASS by shared code only | R2I (not repeated on iOS) | **A2.1** | L |
| F7 | **"Load older"** survives since/echo loads; history > 1 page; empty delta; page-boundary ties; older-load vs delta race; cursor never moves back | **FAIL** (real stack with the installed client code in node; not yet seen on the A16): a since answer's `hasMore:false` overwrites the older-history state | SF §4.4; server `load-older-after-since.observation.txt` | NOT RUN — same shared code (expected to fail until A2.2) | — | **A2.2** | L (thread with > 40 messages) |
| F8 | Incoming / edit / delete with the conversation open (E1–E4) | PASS | R3A §6.1 (`b56eb442`, pre-deploy backend) | observed passively | — | **DEP** (since cursor + commit order), A2.2 | P2 |
| F9 | Post-deploy messages regression (SF §9.4): two quick incoming each once + unread clears; edit then delete without reopening; a Look Into message appears; stream down/up → message appears | NOT RUN | — | NOT RUN | TT §3.2 | **DEP**, A2.2, S | P2 + O (airplane toggle) |
| F10 | Read credit once per newest message, only on screen; read with stream open and closed (polling floor) | PASS | ADT §6.4 D4/D5 (`483d8959`); ADT §6.14 FT-4; window A E1/E2 | PASS ("read here") | R3I §11 (r3g recorder) | **S** (others' read positions removed: check unread/read consumers) | L + P2 |
| F11 | Behind the list: message arrives on the list, open credits, row reads as read | PASS | R3A §6.4 A2 step 3 (`9cecb964`) | NOT RUN | — | — | P2 |
| F12 | Echo fold kept; one extra full reread per own read (`changed` absent by decision) | PASS (unit + device open path) | R3A §3 | n/a (shared) | — | A2.2 must keep it | L |
| F13 | Message actions: swipe-left reply, menu up/down placement, copy, forward, edit (incl. offline edit notice), unsend + inline confirm | PASS (placement, reply, confirm-cancel, offline edit); forward/copy and real edit/unsend NOT RUN | R2A §2 (`1ae72ceb`); ADT §6.14 | PASS (menu, copy, unsend confirm-cancel) | IPX §4; R3I §5 | — | L + P2 |
| F14 | Attachments: pick 4 → 3 with note; 13 MB refused with note | PASS | R2A §4; ADT §6.14 C2 | PASS (synthetic) | IPX §4 C2 (`7f9226c0`) | — | L |
| F15 | Real attachment send / upload / upload retry; unsupported type refusal; HEIC refusal | NOT RUN (upload retry DEP HOLD) | R2A §6 | NOT RUN | R2I §6 | **A2.1** (attachment case) | L + P2 (see `dm-attachment-parity.md`) |
| F16 | GIF picker and GIF send | names PASS; send NOT RUN | R2A `581441ad` | NOT RUN | — | — | L |
| F17 | Group DMs: open (empty group: one reread); create, rename, avatar, members, leave | open PASS; rest NOT RUN | R3A `messages-open-group-probe.json` | NOT RUN | — | — | F (third controlled adult) |
| F18 | Conversation menu: info sheet fits; close DM; block; report counterpart | info PASS; actions NOT RUN | ADT §6.7a | NOT RUN | — | — | F + S |
| F19 | Shared post / board cards in DMs, deep-link prompt, JoinVerseModal | NOT RUN | — | NOT RUN | — | — | L + P2 |
| F20 | Keyboard overlays (no resize), composer above it, dock hidden | PASS | ADT §6.13 `aac6c5e8`; R2A `keyboard-back-and-draft.json` | PASS | IPX §4 K1 (`2a756c2d`) | — | L |
| F21 | Durable draft through process death / offline / resume | PASS | R2A §2 | PASS | R3I §5 (r3c2 harness) | — | L |
| F22 | Look Into (Verse DMs) in Messages: list, open, send text/attachment/GIF to DM, Channel Hub and work-discussion targets; Enter Verse | open/latency only | ADT §6.13 (p50 844 ms) | NOT RUN | — | DEP (SF §9.4) | L + F (a Verse DM counterpart) |
| F23 | Look Into lost response: send is **not idempotent** (P6), manual retry may duplicate | NOT RUN | P6 | NOT RUN | — | — (record as known limit or scope a fix) | L |

## G. Calls (ship in Main)

Voice and video buttons are rendered in **every Main DM header** on phones (`MessagesSection.jsx` `handleVoiceCallClick`/`handleVideoCallClick`, `VcRoomOverlay`, LiveKit; server `/rora/main/calls/*` with no feature flag; `GET /calls/active` polled 4×/min). Android declares CAMERA, RECORD_AUDIO, MODIFY_AUDIO_SETTINGS (never granted on the A16).

| # | Row | A16 | A16 proof | iPhone | iPhone proof | Rerun | Who |
|---|---|---|---|---|---|---|---|
| G1 | Start/join voice and video, mic/camera permission prompt, deny, grant, Settings return | DEP HOLD / NOT RUN | R2A §6 ("two controlled participants") | NOT RUN | R2I §6; IPX IP15 | — | O + P2 (no other test in the same window) |
| G2 | Leave/end, audio route, background/interruption, account change mid-call (`platform/callLifetime.js`: late permission/connect cannot reopen a retired room) | NOT RUN | P6 (fixture only) | NOT RUN | — | — | O + P2 |

## H. Notifications v2 (r5) and badges

| # | Row | A16 | A16 proof | iPhone | iPhone proof | Rerun | Who |
|---|---|---|---|---|---|---|---|
| H1 | Foreground registration negotiates protocol 2; binding `active`; credential stored (no secrets logged) | PASS | R3A header (`v2-adoption-a16.json`, 20:12Z Oct 3); restore 00:24:20Z Oct 4 | PASS | R3I §10 (ee95cb76/harness), §11 re-verify (r3f) | **M** (brief A1: verify on the installed build; new registration answers 201 + confirmed after DEP) | L / iM |
| H2 | First alert, then quiet updates; one notification per conversation with count | PASS | window A grouping (event 1789); D3-a generic→named quietly | PASS (recorder tier) | R3I §11 (r3g, 00:40–00:42Z: `.n1` sound, `.n2`/`.n3` passive, badge 3→4→5) | CLEAN (iPhone) | P2 / iM |
| H3 | Warm tap, cold tap (process killed, frame by frame, lands directly), launcher resume | PASS | R3A §6.1 steps 4–6; C2 (`9cecb964`) | warm PASS (v1, round 1); v2 warm/cold NOT RUN | IPX IP07 (`7dec8bd5`) | M (A16 only if tap path changes); iPhone v2 taps owed | O + P2 |
| H4 | Doze (forced deep idle) delivery | PASS | window A 7a, event 1799 (correlation answered, BR §3.3) | n/a | — | — | — |
| H5 | Force-stop delivery | PLAT LIMIT (OS cancels until reopened; not app-fixable) | ADT §6.6 DM-8 | n/a | — | — | — |
| H6 | Process death mid-enrichment keeps the generic post | PASS | R3A §2 | n/a | — | — | — |
| H7 | Lock screen: previews on/off/on (named vs "Rora / You have N new messages") | PASS | R3A §6.4 L (A2) | PASS (recorder tier) | R3I §11 (owner saw placeholder with real pushes) | CLEAN (iPhone) | O |
| H8 | Open-thread suppression while in front; notifications still post behind the list | PASS (live) | window A step 1 (no notification with chat open); A2 step 3 | NOT RUN (full suppression in the NSE is PLAT LIMIT: filtering entitlement not granted) | R2I §5 | — | P2 |
| H9 | Read here removes the conversation's notification | PASS | A2 step 3 | PASS | R3I §11 (03:07Z, badge 5→2) | CLEAN (iPhone) | P2 |
| H10 | Read elsewhere clears at the next push or foreground | fixture PASS; live NOT RUN | ADT §6.14 r1 suite (S4/S11) | NOT RUN | — | — | P2 |
| H11 | `9+` wording (text cap), iPhone badge real number | fixture PASS; live NOT RUN | ADT §6.14 r1 suite | fixture PASS; live NOT RUN | R3I §3 categories | — | P2 (10+ messages from one sender) |
| H12 | Re-alert after ≥10 min quiet (new run alerts; 9:59 stays quiet) | NOT RUN | server boundary proof only (K §5.2) | NOT RUN | — | — | P2 (timed) |
| H13 | Multiple conversations: separate notifications; clearing one keeps its neighbour | fixture PASS; live NOT RUN | ADT §6.14 r2 suite | device-local PASS; live NOT RUN | R2I §5 | — | P2 + F |
| H14 | Group with two senders: conversation identity and count, never the latest sender | NOT RUN | **DEP HOLD: third controlled adult** (acct 54 to verify) | NOT RUN | TT §3.2 | — | F + P2 |
| H15 | Expiry vs revocation: idle expiry keeps binding; revoked clears natively; logout/end-session revoke only that phone | PASS (r5 table + logout); end-session NOT RUN | R3A §2 `r5-native-suite-run2.json`; D3 | D1 PASS; real `revoked` NOT RUN | R3I §4; TT §3.2 | **DEP** | O + S |
| H16 | Account replacement (see A10) | NOT RUN | — | NOT RUN | — | DEP | O + S |
| H17 | Delayed enrichment: generic first, enriched later; never lose the notification over an avatar | fixture PASS; live natural delay seen (D3-a +3.7 s); controlled failure NOT RUN | ADT §6.14 r3 suite; R3A §6.6 | fixture PASS (Swift 128); live NOT RUN | R3I §10 | — | L (needs a controlled per-request/native failure design) |
| H18 | Offline fallback (push arrives, enrichment fails) | NOT RUN | airplane mode blocks receipt, so it cannot prove this; design a per-request failure or state the limit | NOT RUN | TT §3.2 (iMac: cannot cut only the details request) | — | L / iM + S |
| H19 | First-alert sound / ringer / Focus | alerting importance seen; sound in person NOT RUN | R3A §6.1 | **unresolved**: recorder run woke nothing although `.n1` was active+sound (Focus/Silent unknown) | R3I §11 | APNs fix does not prove it (BR §3.4) | O |
| H20 | Badge: authoritative total, cold-start refresh (D2), other-account answers dropped, logout → 0 | n/a (Android makes no badge call) | R3A §4 | PASS | R3I §4 (r3b harness); IPX IP12 | CLEAN | iM |
| H21 | Stale/foreign tag, revoked, cleared-binding pushes not shown | fixture PASS | ADT §6.14 (S8, F2/F9, F8) | device-local PASS | R2I §5 | — | — |

## I. Links and share

| # | Row | A16 | A16 proof | iPhone | iPhone proof | Rerun | Who |
|---|---|---|---|---|---|---|---|
| I1 | App links warm/cold, both hosts; foreign origin refused; unknown destination | PASS | ADT §6.5 (rel2); R2A batch11 | PASS | R3I §5; R2I | — | L / iM |
| I2 | OS link association | PLAT LIMIT on the debug signer (state 1024); PASS on rel2 | ADT §6.2/§6.5 | PASS (AASA network) | R2I | signed candidate is after the Verse phase | — |
| I3 | Signed-out link → login → destination | PASS | R2A `logout-link-continuation.json` | NOT RUN | — | — | iM |
| I4 | `/p/:token` → browser fallback | NOT RUN | — | PASS | R3I §5 | — | L |
| I5 | `/join/:token`, `/s/:type/:id/:slug`, `/showcase/:verseSlug`, `/main/:verse/preview` | preview swipe-back PASS; rest NOT RUN | ADT §6.9 | NOT RUN | — | — | L + F |
| I6 | OS share sheet out of the app | PASS | R2A | NOT RUN | — | — | iM |

## J. Camera, media, private playback and export

| # | Row | A16 | A16 proof | iPhone | iPhone proof | Rerun | Who |
|---|---|---|---|---|---|---|---|
| J1 | Rora attachment chooser (Take photo / photos or videos / files); OS photo and file pickers open and cancel | PASS | R2A `media-pickers-share.json` | NOT RUN (iOS system menu; real picker owner) | R2I §6 | — | L / O |
| J2 | Camera permission first ask, deny, grant, Settings return; capture creates JPEG | NOT RUN (permission never asked; asking changes it) | R2A §6 | NOT RUN | — | — | O |
| J3 | Private image/video playback (credentialed CORS, Range/seek), private attachment open | NOT RUN | deferred-evidence Phase 4 ("native WebView behaviour unverified") | NOT RUN | R2I §6 | — | L + P2 (a private video attachment) |
| J4 | Attachment export/save (`NativeTransferHost`: authenticated temp file → share/save) | NOT RUN | — | NOT RUN | — | — | L |
| J5 | Post media viewer (next/prev), full-width pictures | pictures PASS; viewer NOT RUN | ADT §6.11 | pictures at card width | R3I §5 | — | L |

## K. Navigation, gestures, keyboard

| # | Row | A16 | A16 proof | iPhone | iPhone proof | Rerun | Who |
|---|---|---|---|---|---|---|---|
| K1 | Android system Back: DM → list → Feed; Settings section → list; Verse Create; comments sheet; message menu; root minimises; nothing open after Feed mounted | PASS | R3A §6.2 (`9cecb964`); ADT §6.9 R1–R3 | n/a | — | M (spot) | L |
| K2 | Edge swipe back everywhere; half sheets swipe toward their edge; swipe-left reply | PASS | ADT §6.10 | PASS | IPX §4; round 1 | — | L |
| K3 | Gesture-navigation mode | PASS | R2A `gesture-navigation.json` | n/a | — | — | L |
| K4 | Dock: five tabs, no tap flash, last content clears the dock; section transitions | PASS | ADT §6.9, §6.11 `9311c73e` | PASS (owner, round 1) | IPX §4 note | — | L |
| K5 | Keyboard never resizes the app (login, DM, sheets) | PASS | ADT §6.13 `aac6c5e8` | PASS (iOS path) | IPX §4 K1 | — | L |

## L. Accessibility

| # | Row | A16 | A16 proof | iPhone | iPhone proof | Rerun | Who |
|---|---|---|---|---|---|---|---|
| L1 | Accessible names: 0 unnamed controls on Feed, Messages, Hub, Overview, Profile, Settings | PASS | R2A `a11y-names.json` (`581441ad`); later fixes R3A §5 | static review: 25 findings, 6 high fixed | R3I §6 (`9e133280`) | M (round 3 a11y lane changed source) | L |
| L2 | **Real TalkBack / VoiceOver operation**: reach and activate controls, focus into/out of dialogs and long-press menus, focus return | **NOT RUN** | R3A §5 | **NOT RUN** | R3I §6 | — | L (A16 TalkBack session) / iM + O |
| L3 | Large text 1.3, display size, reduced motion | PASS (live reduced-motion toggle PLAT LIMIT: read at launch) | R2A `a11y-text-display-motion.json` | Dynamic Type NOT RUN | IPX IP16 | — | L / iM |
| L4 | Touch long press moves focus into the menu | NOT a fix (focus stays on page) | R3A §5 | — | — | — | L |

## M. Background, kill, offline recovery, performance

| # | Row | A16 | A16 proof | iPhone | iPhone proof | Rerun | Who |
|---|---|---|---|---|---|---|---|
| M1 | Network recovery: realtime drop → polling → reconnect and catch-up; stream refused → backoff | PASS | ADT §6.13 | simulated PASS | IPX IP14 | **DEP** (SF §9.4 stream down/up) | L + O |
| M2 | Real offline send in the foreground (airplane) and recovery | PASS (offline 43 s) | ADT §6.14 (`8d4c7aca`) | NOT RUN | R2I §6 (owner) | A2.1 | L / O |
| M3 | Launch performance 5 cold / 10 warm on one candidate | PASS on `581441ad` (cold `am start` 963 ms, first usable 4174 ms; warm 108 ms) | R2A §7 | measured on harness `9e133280` (cold first content 2.37 s; warm 382 ms) | R3I §5 | **M** / CLEAN | L / iM |
| M4 | Request discipline: idle DM 0.12 req/s; one incoming DM = 1 full load; behind list = 0 | PASS | ADT §6.13–6.14 | idle profile 8 requests / 3 min | R3I §5 | A2.1/A2.2 must not add loads (keep the safe reread) | L |

## N. Main Verse cards, entry and return (full Verse campaign is next; see `verse-phase-inventory.md`)

| # | Row | A16 | A16 proof | iPhone | iPhone proof | Rerun | Who |
|---|---|---|---|---|---|---|---|
| N1 | Hub card → Preview → back to hub; coming-soon / invite-only states | preview PASS; states NOT RUN | ADT §6.9–6.10 | NOT RUN | — | — | L |
| N2 | Feed/Profile Verse cards → Enter / comment count → discussion in the Verse | NOT RUN | — | PASS (generic card) | R3I §5 (r3d) | — | L |
| N3 | Overview subaccount → Enter verse / Open panel | NOT RUN | — | NOT RUN | — | — | L |
| N4 | Return from a Verse to Main (Exit Verse, back, swipe, dock) | NOT RUN | — | NOT RUN | — | — | L |
| N5 | Role-sensitive metadata: Owned stats, members, founding badge, Look Into `canEnterVerse`/`canSendMedia`, member vs non-member | NOT RUN | — | NOT RUN | — | — | F + P2 |

## O. Build hygiene for M

| # | Row | A16 | A16 proof | iPhone | iPhone proof | Rerun | Who |
|---|---|---|---|---|---|---|---|
| O1 | No diagnostics or fixtures in the M build: no `VITE_MOBILE_PUSH_PROOF`, no realtime label flag, no fixture credential / `adb reverse` / loopback fixture origin (debug-only, refused unless debuggable); iOS harness and NSE recorder absent | PASS on `69939a05` (no `adb reverse`, no fixture) | R3A header, §9 | **FAIL today: installed build is the r3g recorder** | TT §2 | **M** / CLEAN | L / iM |
| O2 | Installed artifact = built artifact; packaged web assets = synced copy; Firebase identity; full APK hash and signer recorded | PASS for `69939a05` | `build-provenance-r3-noflash.json` | clean `ee95cb76` receipt | R3I-ev `checkpoint3-readiness.json` | **M** | L / iM |
| O3 | Legal source bindings verified after every merge; only affected bindings re-recorded | PASS (306/306 after `afab5962` merge, per lead) | lead's session | PASS (306 at each merge) | R3I §1 | **M** | L / iM |

---

## Summary for the lead

- **FAIL now (fixes in flight):** F4 lost-response duplicate (A2.1, device-evidenced), F7 "Load older" lost after a since load (A2.2, real-stack evidence), C12 edit feedback says "Changes saved." for held/refused edits (A2.3, source evidence). The iPhone runs the same shared code: NOT RUN there, expected to fail until the fixes land.
- **Must rerun after the 10-04 deploy (DEP):** A7 logout scope, A9 end-this-session, A10/H16 account replacement, H15 revocation, F8/F9 messages regression (+ stream down/up M1), C13 edit gate end to end.
- **Server-dependent (S):** F10 read handling after others' read positions are removed; C13 portal Clear/Restore race; recipe-metadata screening (Verse phase).
- **Never run on either phone (shipped):** Main composer (C8–C11), likes/comments/saves (C3, C5, C6), calls (G1–G2), group create/manage (F17), inbox actions (D12), private playback/export (J3–J4), camera (J2), real TalkBack/VoiceOver (L2), settings changes (E3–E8), account lifecycle (A13–A14), OAuth (A2, E6), first-run tour (B5), Look Into sends and their non-idempotent retry (F22–F23).
- **v2 rows still open:** 9+ live, 10-min re-alert, multiple conversations live, two-sender group (third adult needed), read elsewhere live, iPhone foreground/taps on v2, end-session revoke, account replacement, controlled delayed-enrichment and offline-fallback designs, first-alert sound.
- **iPhone-specific:** installed build is a diagnostic recorder build (O1 FAIL until the clean baseline); H2/H7/H9/H20 proofs are harness/recorder tier → CLEAN reruns.
