# 2.2.19f laptop client report (15 Nov 2026)

**Owner's request (15 Nov):** "A small UI change, the bback button in create a verse, remove the border and replace thr icon with the '<' icons instead and make it a bit larger. Then the elipsis, make it vertical instead(the icon that is) and give it a thin white border, .1 opacity and then when in the draft page, do the same thing with the draft back button and add the swipe back functionality. THen give me a brief for the imac to do the same or it can build from ur release or whatever is the best way here"

**Branch:** `laptop/2219f-client`, from `main` `0b730fb3` (2.2.19e plus its receipts). This is client only.

| Item | State |
|---|---|
| Create Verse back: no border, a larger "<" | **Fixed** |
| The ⋯ menu: a vertical icon with a thin white edge at 0.1 | **Fixed** |
| Drafts page back: the same as Create Verse's | **Fixed** |
| Drafts page swipe back | **Fixed** |

## Changes
- **Back buttons:** the phone form's back and the Drafts page's back.
  - Lucide `ChevronLeft` at 28 (was `ArrowLeft` 19), with no border and no fill, in the primary text colour.
  - The tap area is 44 × 44 on a phone.
  - The same family as a DM thread's back ("<", borderless).
  - A visible focus ring for keyboard use.
  - The desktop window keeps its Close (X). Its Drafts back gets the same borderless "<".
- **Menu:** `EllipsisVertical` (⋮) at 20, with a 1px `rgba(255,255,255,0.1)` edge. Size, position and the menu itself are unchanged.
- **Drafts swipe back:**
  - A sideways swipe on the Drafts page slides the list away and returns to the form. The creator stays open.
  - It uses the creator's existing gesture (`useCreatorSwipeBack`), which gains an optional `exclude` setting. The Drafts page passes only its header controls, so a swipe may start on a draft row (rows are buttons).
  - The hook's other caller (`VerseCreatorFlow`, the legacy creator) keeps its default.
  - On the form, the swipe still closes the creator, as before.
- **Files:**
  - `rora-frontend/src/pages/VerseGenerateFlow.jsx`;
  - `rora-frontend/src/main/mobile/useCreatorSwipeBack.js`;
  - `rora-frontend/src/verse-generate.css`;
  - `rora-frontend/tests/visual/verse-create-2219e.spec.ts`.
- **Binding:** `VerseGenerateFlow.jsx` is legally bound. Its hash was re-recorded (`b0f16f36` to `5cd329c3`), and integrity is OK. No legal text changed.

## Verification
- **ESLint:** the changed files are clean.
- **Unit suite:** `npm run test:mobile`: 751 pass / 0 fail / 4 skipped.
- **Playwright:** `tests/visual/verse-create-2219e.spec.ts`, 3/3. A new touch test (390×844, touch enabled) checks:
  - the back: border 0, no fill, `lucide-chevron-left` at 28;
  - the menu: `lucide-ellipsis-vertical`, a 1px edge at `rgba(255, 255, 255, 0.1)`;
  - the Drafts back: borderless chevron;
  - a touch swipe that starts on a draft row returns to "Create your new verse", with the creator still open.
  - The 2.2.19e phone and desktop tests still pass.
- **A16, in-place install:**
  - **Build:** 2.2.19 (2219), release profile, site origin `app.rorasocial.com`. Entry **`index-DD4I6wC4.js`**, APK SHA-256 **`CF45CA1BA0F3A1AD67682A5DFCAFA995B1988F7416CDB7C81089D7F87D62FE7C`**. This is a test build; the release build comes from the server's tag.
  - **Before:**
    - The phone was on its home screen, with Rora in the background on an empty Drafts page.
    - Rora was brought forward to read the stores, because a backgrounded WebView does not answer.
    - Journal drafts 0, actions 0, Verse drafts 0.
  - **Header:** the "<" is borderless and larger, and the ⋮ has its thin edge.
  - **Drafts:** a native swipe (`adb shell input swipe`, left to right, 280 ms) returned to the form, with the creator still open.
  - **Close:** the "<" closed the creator.
  - **After:**
    - Counts 0 / 0 / 0, equal to before.
    - The phone was returned to its home screen.
    - Lock released, no `adb forward`.
    - Nothing was typed, sent or saved.

## Not changed
- No server code, migration, variable, policy or legal text.
- No native shell or dependency.
