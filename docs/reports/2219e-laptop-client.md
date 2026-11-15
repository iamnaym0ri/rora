# 2.2.19e laptop client report (15 Nov 2026)

**Owner's request (15 Nov):**
- Verse creation on the iPhone fails at the last step ("connection lost"), and a retry then says the address is taken although no Verse exists. Check "ethereal" and "3ethereal".
- Add drafts to Create Verse. "replace the info button with an elipsis button that will contain the drafts option and the info button instead"
- Upgrade the loading screen completely, and refine the completion page.
- Google sign-in on Android always assumes one Google account.
- All of this is "part of 2.2.19 since its a small fix… u do u part, and then the server".

**Branch:** `laptop/2219e-client`, from `main` `f93a22bf`, in the worktree `C:\rw\2219e-laptop`.

| Item | State |
|---|---|
| Google sign-in assumes one account | **Fixed** (backend; ships with the server's API deploy) |
| Drafts in Create Verse, behind a ⋯ menu that replaces the info button | **Fixed** |
| Loading screen upgrade | **Fixed** |
| Completion page refinement | **Fixed** |
| Address says "Available", then Assemble says taken | **Partially fixed.** Client fixed; server cause and orphan rows are in the server brief |
| Why the iPhone assembly fails | **Deferred to the server.** Needs production logs; findings below |
| Android has the same hidden problems | **Audit:** yes, the same ones (below); fixed by the same client and server changes |

## 1. Google sign-in always picks one account (fixed, backend)
- **Cause:**
  - `beginOAuth` in `backend-logic/roraArch/mainController.js` started Google's sign-in with no `prompt` parameter.
  - Without one, Google signs in silently with the account already signed in to the phone's browser and never shows its chooser.
  - Verse creation's sign-in and account linking use the same start, which is why it happened "even in verse creation".
- **Fix:** `GOOGLE_AUTHORIZATION_OPTIONS = { prompt: "select_account" }` in `roraArch/contracts/providerSignup.js`.
  - It is spread into `passport.authenticate` only when the provider is Google.
  - It asks for no extra permission. Consent still appears only when Google needs it.
- **Binding:** `mainController.js` is legally bound. Its source hash was re-recorded in `shared/legal/release.json` (`260dbc6f` to `d733ef54`), and `assertLegalArtifactIntegrity` is OK.
- **Test:** `backend-logic/tests/release2219eGoogleAccountChooser.test.mjs` runs the real `passport-google-oauth20` strategy and reads the redirect Google would receive. It checks:
  - `prompt=select_account`;
  - scope `profile email`;
  - a state;
  - no `login_hint`;
  - that without the option there is no prompt;
  - the wiring in `beginOAuth`.
  - **Result:** 4/4, and 36/36 together with the 2.2.16 and 2.2.18 provider tests.
- **Live only after the API deploy.** The owner verifies it on the A16: agents never sign in.

## 2. Create Verse drafts (fixed)
- **Menu:**
  - The header's info button became a ⋯ button ("More options").
  - It opens a small black menu, like a post's more menu, with **Drafts** (with a count when there are any) and **About AI setup**.
  - About AI setup opens the same text as before. Its copy is unchanged, and it is still bound.
  - Back, Escape or a tap outside closes the menu first.
- **Storage:**
  - Drafts live on the device only, in IndexedDB `rora.verse-drafts.v1`.
  - Each record carries its account id; every read filters by it, so another account on the device never sees them.
  - Images are stored as bytes plus name, type and position (not Blob objects, which some WebViews have failed to store).
  - Nothing is sent to Rora. A draft reaches the server only when the person presses Assemble, as before.
  - When the session reports that the account no longer exists (`account_missing`), that account's drafts are removed.
- **When a draft is saved:**
  - 0.8 s after typing stops;
  - on every way out (back arrow, Close, Android Back, edge swipe, backdrop);
  - when the app goes to the background (`visibilitychange`/`pagehide`);
  - when the page is torn down;
  - before Assemble sends anything.
  - Opening a draft and leaving it untouched changes nothing, not even its day.
  - Emptying the form by hand removes that draft.
  - The draft is removed once its Verse exists: after a successful assembly, or after recovery finds the Verse.
- **What counts as a draft:** a name, an address typed by hand, a description or an image. The privacy choice alone does not count.
- **Drafts page:**
  - rows are separated by day (Today, Yesterday, then the date), styled like Verse posts' day separators in a profile;
  - each row shows its title in the owner's order: name, else `/verse/address`, else a description snippet, else the image file name;
  - under the title, a plain line says what else it holds (for example "Description and 2 images"), plus the time;
  - a tap fills the form (images included) and returns to it.
  - **Delete:** works like the Main inbox. The bin in the header starts selection, then "{n} selected", "Select all"/"Deselect all" and "Delete selected". Deleting the draft that is open in the form also clears the form, so autosave cannot bring it back.
- **Files:**
  - `rora-frontend/src/pages/verseDrafts/verseDraftLogic.js`;
  - `verseDraftStore.js`;
  - `VerseDraftsView.jsx`;
  - `rora-frontend/src/pages/VerseGenerateFlow.jsx`.

## 3. The assembly screen (fixed)
- **What replaced the pulsing icon:**
  - an overall bar with a percentage and the time so far, under the Verse's name and address;
  - one row per step.
- **Each step row has:**
  - its own small animation, built from the same four blocks:
    - understanding: a light passes in reading order;
    - choosing: one block at a time is picked out;
    - fitting: the blocks drop in;
    - layout: a frame forms;
    - assembling: the blocks fill from the bottom;
  - a plain line saying what is happening, which becomes a past-tense line when done;
  - its own bar.
  - Finished steps turn green with a check that draws in.
- **What is measured, and what is paced:**
  - Image upload is measured: it is a first step, "Sending your images", showing bytes sent.
  - The server's steps are paced from their measured timings, the same clock the screen always used. They keep the old rule that nothing claims to be building before 7 s, while a refused description can still arrive.
  - The last step and the overall bar never reach 100% until the server answers. Then everything completes for 0.7 s before the summary.
- **The line under the bar:**
  - "This usually takes under a minute.";
  - after 45 s, "Taking a little longer than usual…";
  - after 90 s, "Still building…".
  - On a dropped connection, the screen turns amber: "The connection dropped… Checking whether it finished." It no longer looks frozen while the recovery lookups run.
- **Footer:** "Keep Rora open until it finishes." It adds "Your details are saved in Drafts…" only once the draft has actually been saved.
- **Reduced motion:** no animation, and bars jump without easing.
- **Files:** `rora-frontend/src/pages/verseAssembly/assemblyProgress.js` and `AssemblyProgressScreen.jsx`, plus `verse-generate.css`.

## 4. The completion page (refined)
Reading order:
1. **Ready, and where it lives:**
   - "Assembly complete", in sentence case instead of small capitals;
   - the name, in the creator's own font;
   - the address;
   - the one-line shape;
   - the tagline;
   - a new line saying who can see the Verse, in plain words.
2. **"What we chose and why":**
   - one panel with a row per choice: "Kind of Verse", "Layout", "Look and feel";
   - each row gives the choice, then the reason;
   - the panel opens with "Rora picked these from your description. You can change any of them later."
3. **"Your starting blocks":**
   - how many sections it starts with, and that they are empty until filled;
   - each section marked with a single block.
4. **"Made easier to read":** the readability adjustments, explained.
5. **New "What happens next":** Enter opens Set up your Verse in the Command Panel, and nothing is final.
6. **Actions:** "Enter Verse", and "Assemble a different version" with a plainer note.

The recovered-Verse screen got the same treatment.

## 5. The address and the iPhone failure (partially fixed; server part briefed)
**What the laptop found, from the code (Explore pass plus reading):**
- **Two checks with different rules:**
  - The form asked `GET /verses/resolve/:slug`, which hides Verses that are not live (provisioning, failed, discarded, archived).
  - Assemble's Gate 1 (`translationRoutes.js` ~471, `verseModel.fetchVerseBySlug`) refuses any row with that address, whatever its status.
  - So an address held by an unfinished Verse shows "Available", and Assemble refuses it. That is exactly "ethereal"/"3ethereal" if they are such rows.
- **The client made it worse:** it read *any* error as "Available", including a dropped connection, a 429 or a 500.
- **Rows that are never cleaned up:**
  - The `verses` row is inserted mid-assembly.
  - A failure after the insert can answer 502 `create_failed` with no `verseId` (`resolver.mjs` ~445–473), and the row stays `provisioning`/`failed`.
  - Nothing cleans it up later.
  - Those rows are hidden from the person's Verses and from Discover, so they are invisible yet hold the address.
- **Why "connection lost" on the iPhone, most likely:**
  - Cloudflare ends a request with no answer after ~100 s (524).
  - The other candidate is a server failure after the insert.
  - The client then probes resolve, which cannot see the unfinished row, and said "it was not created".
  - With images attached, the multipart deadline (`platform/multipartDeadline.js`) replaces the request's 180 s timeout with its 15-minute bound and a 120 s idle limit after the last uploaded byte. That is not the cause (Cloudflare's 100 s is shorter), but it is why the edge, not the app, ends long image assemblies.
  - Only the server's logs can say which happened. That is in the server brief (B1).

**Client fixes in this branch:**
- Only a 404 from resolve means free. Any other error shows "Couldn't check right now. Assemble will check it again."
- Answers for an address the person has since changed are dropped.
- The form and the reroll first ask the server's new availability route (`GET /verses/address-availability/:slug`, server brief B2), which answers what Assemble will answer.
- Until that route exists, the client falls back to resolve. Shipping the client first is safe.
- After a dropped connection, the copy says "…so it wasn't created. Your details are still here." It no longer claims nothing exists.

**Android audit:**
- The same shared code and the same server paths run on Android, so Android has the same two problems:
  - the check calling an address "Available" on any error;
  - orphan rows holding addresses.
- It did not show on the owner's Android attempts only because those assemblies finished.
- Both client fixes are in the shared code; the server part covers both platforms.

## 6. Verification
- **Unit:**
  - `rora-frontend/src/platform/verseCreate2219e.test.mjs`: 10/10. It covers the draft rules, row titles and contents lines, day grouping, image bytes round-trip, the 7 s building rule, step and overall progress, never 100% early, monotonic progress, and the upload step.
  - `npm run test:mobile`: 751 pass / 0 fail / 4 skipped. One earlier run had a single unrelated timing failure that did not repeat.
  - Playwright 2/2 again after the width fix.
- **Lint:** ESLint on the whole frontend: 0 errors (153 existing warnings).
- **Build:** `vite build` OK.
- **Legal:** `assertLegalArtifactIntegrity` OK after re-recording `VerseGenerateFlow.jsx` (`424ae9d1` to `b0f16f36`). Its legal text is unchanged.
- **Playwright:** new spec `rora-frontend/tests/visual/verse-create-2219e.spec.ts`, 2/2, on a phone (390×844) and a desktop window (1440×1000), against mocked APIs and a controlled clock.
  - **Phone run covers:**
    - the menu, and About AI setup;
    - Drafts empty;
    - a draft saved on leaving, then listed with seeded drafts across three days, with the menu count 4;
    - select 2 → Delete selected;
    - tap → form filled;
    - "ethereal" → "Already taken", then the real address → "Available";
    - Assemble → progress at 2 s, 10 s (step 3 active) and 26 s (step 5 active) → 100% → summary;
    - the draft removed after success.
  - **Existing spec:** the desktop test of `verse-assembly-overlay.spec.ts` passes with the new screens. Its phone test was already stale before this branch: it expects a 250px textarea and a pink Assemble button, neither of which has been true since earlier releases. It is left untouched.
- **A16:** see §7.

## 7. A16 (in-place install, read-only)
**Setup:**
- Galaxy A16, test account, signed in throughout.
- In-place `adb install -r` of a debug-signed release-profile build: 2.2.19 (2219), site origin `app.rorasocial.com`, live API.
- Phone lock taken. Nothing assembled, sent, saved, followed or liked.

**Builds installed:**
- First `6efadd58`: entry `index-bEtFtEa7.js`, APK SHA-256 `524EDC45…733F`.
- Then, after the fix below, `abfdf382`: entry **`index-EtRdEwdH.js`**, APK SHA-256 **`D8B43131B68DD7339302EA15C7919BD2F95D146202C1E513B2F923A6FC651E99`**.
- These are test builds. The release build comes from the server's tag.

**Before:**
- Rora in front on Verses › Joined.
- Durable journal: drafts 0, actions 0.
- Entry `index-Q0ePO1Sb.js` (2.2.19d).

| Check | Result |
|---|---|
| New bundle loads, session kept | PASS: `index-EtRdEwdH.js`, signed in |
| Create header: ⋯ instead of (i) | PASS: `.vg-menuButton` present, the old info button gone |
| ⋯ menu | PASS: "Drafts" and "About AI setup" |
| Drafts, empty | PASS: "No drafts yet". IndexedDB works in the Android WebView (no "can't be opened" message) |
| Android Back on Drafts | PASS: returns to the form; the creator stays open |
| Leave with a typed name | PASS: a temporary name was typed into the empty name field and the creator closed with its back arrow. One draft was stored (`slugManual: false`, no images) |
| Reopen: menu count, list, restore | PASS: the count shows 1; Drafts lists it under "Today" with its time; a tap fills name and address |
| Address check on the live API | "ethereal" and "3ethereal" both show **Available** (see below) |
| Select and delete | PASS: bin, then "1 selected", then "Delete selected"; the store is empty; the open form was cleared with it |
| Android Back with the menu open | PASS: closes only the menu; a second Back closes the creator |
| Found a defect, fixed | The ⋯ button and the Drafts bin rendered as narrow ovals: `.main-shell-root button { width: auto }` outranked their width. Fixed in `abfdf382`; on the reinstall the button measures 44×44 |

**After:**
- Verses › Joined, as found.
- Verse drafts 0, journal drafts 0 / actions 0, equal to before.
- Lock released, no `adb forward` left.
- Screenshots are in the laptop's job folder (not committed).

**Live API evidence for "ethereal" / "3ethereal"** (read-only GETs from the A16's signed-in WebView):
- `GET /verses/resolve/ethereal` and `/verses/resolve/3ethereal`: both **404 `{"error":"Verse not found"}`**. No live Verse holds either address.
- `GET /verses/address-availability/…`: 404 (route not built yet). So the new client correctly falls back to resolve, and shows "Available".
- The owner saw Assemble refuse both addresses. Resolve finds no live Verse and Assemble's Gate 1 matches any row. So both are almost certainly held by unfinished rows, as described in §5.
- The server confirms this from the database (brief B1) and makes the check and Assemble agree (B2, B3).

## Not changed
- No server code other than the Google option.
- No migration, variable, policy or legal text.
- No native shell or dependency.
