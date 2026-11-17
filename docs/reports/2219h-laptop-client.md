# Release 2.2.19h, laptop client: errors as 5-second toasts, GIF limits (17 Nov 2026)

**Owner, 17 Nov:**
- "any errors should be displayed via the internal toast system that dissmiss after 5 seconds not static banners"
- "yes convert the other errors to toasts too then let me knoe when to send the server brief"
- On the GIF frame limit: "can i increase it? to 200?", then "Whats an even etter limit that is reasonable and better in the long run that 200?" and "if its above 200 then lets set it"

**Branch:** `laptop/2219h-client`, on top of `main` `0babc02b`. Server brief: `rora-coordinator\sweep\brief-server-2219h.md`.

## Status

| Item | Status |
|---|---|
| Create Verse errors as 5 s toasts | **Fixed** |
| Command Panel image errors as 5 s toasts | **Fixed** |
| Other surfaces' error banners as 5 s toasts | **Fixed** where the error is a transient failure (about 60 sites in 40 files); **kept in place** where a toast would lose something or cannot show (below) |
| Every other `toast.error()` closes after 5 s, not 4 s | **Fixed** (toast host default) |
| A toast whose tapped control has gone stayed invisible | **Fixed** (`AppNoticeHost`) |
| GIF limit: 300 frames, 64 Mi pixels, on the client | **Fixed** |
| The same limit on the server (`backend-logic/shared/imageLimits.js`) | **Deferred to the server** (brief H1: measure, then set) |
| Shrink oversized GIFs on upload instead of refusing them | **Deferred**, a proposal for the server |

## 1. The shared mechanism

`src/platform/ErrorToast.jsx` (new):
- `showErrorToast(message, id)` raises `toast.error(text, { id, duration: 5000 })`.
- `<ErrorToast message id />` takes the place of a static banner. It renders nothing and raises the toast whenever `message` becomes a new, non-empty string.
- Each surface has its own `id`, so a newer error from that surface replaces the older one instead of stacking.

**Toast host defaults:** the native `AppNoticeHost` (`useToaster`) and the website `<Toaster>` (`main.jsx`) now default errors to 5 s and keep other toasts at 4 s. So the roughly 200 older `toast.error(...)` calls also close after 5 s.

**`AppNoticeHost` fix:** a toast is shown at the control that was tapped. When that control had gone (Create Verse's Assemble button gives way to the assembly screen), the toast stayed `visibility:hidden`, which made a quick assembly failure invisible. It now goes where a header message goes. This applies everywhere.

## 2. What became a toast

Each site keeps its error state and when that state is set or cleared; only the display changed. The toast id is in brackets.

**Create Verse and Command Panel:**
- **VerseGenerateFlow:** form, picture and assembly failure (`create-verse-error`). After a failure the screen keeps what it means (what was removed or kept, details saved in Drafts) and Try again / Change details, as plain text, not a red box.
- **commandPanelDesignSection:** `verse-design-error`.
- **VerseCreatorFlow:** `verse-creator-error`.
- **commandPanelResourcesSection:** `command-panel-resource-error`.

**Sign-in and account:**
- **Login:** a sign-in failure (`login-error`). **A ban or suspension stays in place** with its appeal link (now flagged `_banned` / `_suspended`, not matched by text).
- **Register:** each step's form error (`signup-step1/2/3-error`); the legal-acceptance message stays.
- **AccountStateScreen:** `account-state-error`.
- **SettingsProviderRow:** `settings-connected-accounts-status-error`.
- **SettingsBlockedUsers:** search (`settings-blocked-users-search-error`).

**Main:**
- **FeedSection:** pull to refresh (`feed-refresh-error`).
- **ProfileSection:** pull to refresh (`profile-refresh-error`) and friend actions (`profile-friend-action-error`).
- **ProfileSaveReview:** a failed profile save (`profile-save-review-error`).
- **OverviewSection:** deactivate, membership and default switch.
- **MainInboxOverlay:** `inbox-action-error`.
- **MainPostDeleteConfirm:** `main-post-delete-error`.
- **MainComposerOverlay:** `main-composer-error` and `main-composer-files-error`.
- **MainCommentsSheet:** `main-comments-mutation-error`.
- **VerseShareRecipients:** `verse-share-delivery-error`.
- **ReportUserModal:** `report-submit-error`.
- **VerseSupportAccessSection:** decision and revoke.

**Verses:**
- **Action sheets:** invite, room and channel create/edit, suggestions, design (7 sites).
- **chatBlock:** the group modal.
- **dmThreadBlock:** delete and group, now 5 s with ids.
- **SwitchboardMessageList:** message actions and the attachment line.
- **aestheticDiscovery:** search.
- **postFocusBlock:** boards, comments and comment actions.
- **ReaderComposer:** the composer error.
- **ShowcaseHost:** delete.
- **useRoomFailureRemoval:** a refused room upload.
- **Aesthetic phone:** Boards (save, delete), Connections, Explore search, Messages (group, message actions, thread), PostFocus (comment, save), Profile (message), ProfileEditor (banner and picture upload failures).

**Elsewhere:** CommentDelivery, NativeWorkDiscussion, ReplyContinuation, AestheticActivity (desktop) and OutreachDraftsPanel.

**Doubled notices removed.** One failure used to raise both a banner and a toast; now it raises one 5 s toast:
- Login and Register: the generic failure path.
- ReportUserModal: the 4 s pill plus the banner.
- ProfileSection: friend request send/unsend and a profile picture refusal.
- Profile save: the server's message toast plus "Couldn't confirm…". It is now one toast, which uses the server's words when the server answered.
- VerseCreatorFlow: the review-step callout.

## 3. What stays in place, and why

1. **A load failure that replaces a screen or list and offers Retry / Try again.** As a toast it would leave an empty screen with no way forward. Examples: feeds, profiles, Verse lists, inbox, settings panels, Aesthetic phone lists, the Command Panel library, `load more` errors (its only Try again).
2. **A message tied to one field:** email, password, code, username, birthday, slug "Address already taken", the disconnect password, file fields.
3. **Outcomes, not errors:**
   - ban and suspension with appeal;
   - age and sign-up eligibility (SignupGate, BirthdayCompletion, RegisterComplete);
   - the legal acceptance gate and InfoPageFrame;
   - teen data-deletion outcomes (ParentDataPanel, ParentDataRecovery);
   - "That picture wasn't approved";
   - the child-safety "Report not confirmed" notice and the Command Panel request-access refusal (both asserted in place by contract and sweep tests);
   - a Command Panel partial write.
4. **Notices with their own actions, or that are not errors:**
   - the call island and the Verse posting island (owner-specified);
   - the composer's "Remove refused files";
   - chat send and edit errors with the Community guidelines link and Remove/Dismiss;
   - the Channel Hub profile conflict banners;
   - a Switchboard live region;
   - shared error lines that also carry non-error outcomes (postCuration, ShowcaseComposer, ReaderOverlays).
5. **Screens shown instead of the whole app**, which therefore have no toast host: the legal acceptance gate (LegalConsentOverlay) and account-deletion recovery (DeletionRecovery). `AuthProvider` renders them in place of the app tree, so a toast there could never appear. The browser comparison caught this (§8); their errors stay in place.
6. **SettingsErrorBanner:** a list of per-field rejections that are already shown under each field, while a failed save already raises a toast.

## 4. Picture limits (client)

`src/pages/verseAssembly/verseImageCheck.js` `VERSE_IMAGE_LIMITS` is now 12 MB, 8192 px per side, a **64 Mi** pixel budget (every frame counted), and **300** frames. Before, the budget was 32 Mi and the limit 100 frames.

The pixel budget is the real guard on the decoder's memory and time:
- a 736 × 414 banner GIF reaches about 220 frames;
- 640 × 360 reaches about 290;
- 480 × 270 reaches all 300.

The server must set the same values after measuring (brief H1); until then the server keeps refusing above 100 frames / 32 Mi.

## 5. Legal bindings

Re-recorded with integrity OK:
- `main.jsx`, ReportUserModal, FeedSection, SettingsProviderRow;
- Login, Register, VerseGenerateFlow, AestheticPhonePostFocus.

**No wording changed.** A script compared each bound file's removed lines with the file: only class names and code left, no visible text.

## 6. Verification

- **`npm run test:mobile`:** 758 pass, 0 fail, 4 skipped.
- **Every `src/**/*.test.mjs` file**, run on this change and on the previous commit (`a7890271`, in a separate worktree): the same 2 files fail on both, with the same counts (`savedPostEnter`, `UpcomingPolicy`). Nothing new fails.
- **Every `tests/**/*.test.mjs` file**, same comparison: the same 7 files fail on both, with the same counts. Nothing new fails.
- **Updated tests:** `mainPostDelete.test.mjs` (8/8) and `release2216.test.mjs` (6/6) now assert the toasts; `verseCreate2219g.test.mjs` (16/16 with 2219e) covers 300 frames and the pixel budget.
- **Playwright** `verse-create-2219e.spec.ts` 4/4:
  - a 350-frame GIF is refused in a toast;
  - the assembly-failure toast is visible on the phone layout (the `AppNoticeHost` fix);
  - screenshots `phone-h1-gif-toast.png` and `phone-h2-failure-toast.png`.
- **Playwright, the other edited specs:** see §8, run on both trees.
- **ESLint** on every changed file: 0 errors.
- **`vite build`:** OK.

## 7. Known limits

- **A repeated identical error.** If a surface sets the same error text again *without clearing it first*, React does not re-render and no new toast appears. The surfaces checked clear their error when an action starts, so a retry that fails again raises a new toast. A banner hid this, because it simply stayed up.
- **Clearing doesn't close the toast.** When an error clears, the toast is not closed early; it closes on its own within 5 s.
- **Web toasts look different.** On the website, react-hot-toast's own `<Toaster>` draws errors (`role="status"`), not the Rora app notice, so web specs look for either.

## 8. Playwright comparison of the edited specs

**Run:** the 10 edited `tests/visual` specs plus `verse-create-2219e`, on the previous commit (`a7890271`, a separate worktree) and on this change.

**The previous commit:** 51 pass and 116 fail. The failures need a local API on port 5000 (`ECONNREFUSED`), or were already stale. Each one waits for its timeout, which is why a full run takes about 48 minutes.

**This change:** every one of the 51 passes. Two real problems were found on the way and fixed:
- **The legal gate's "We couldn't log you out" message.** The gate is drawn without a toast host, so it is back in place (§3.5).
- **Spec locators.** On phone-sized pages the website's own toaster is hidden and the app's notice shows instead. The specs now match only a *visible* toast (`filter({ hasText, visible: true })`).

**Also checked:** the tests that failed on this change and had *not* passed on the previous commit fail there too. Run alone on both trees:
- `verse-b6-frame` "long active visit … root arrow";
- `SR6-06 400`;
- `legal-update` "proposed privacy/terms".
