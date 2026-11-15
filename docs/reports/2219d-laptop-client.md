# Release 2.2.19d: a refused share no longer blocks its recipients (laptop, 15 Nov 2026)

**Owner, 15 Nov 2026:** "Look into why i still cant share someone elses post, not because there is an error but the failed test from last time still isisnt gone, there is an x on the available frieds to share, check A16 current screen to see".

**Base:** `origin/main` `91521273` (= `release/2.2.19c` + its records). **Branch:** `laptop/2219d-client`. Client only; no server change.

## What the A16 showed
- **The sheet:** "Share this verse post" for post 3529 (the one 2.2.19c's server fix made shareable). All three friend rows read "This share was not sent. Access or delivery was refused." (red ✕), and Send was disabled.
- **The cause:** the phone's own share records (`rora.recovery.v1`) still held the three attempts the server refused before 2.2.19c (state `failed`, 404).
  - `shareDeliveryState` marks a failed record `retry: false`.
  - `deliverShares` refuses to resend it.
  - The Send button skips any recipient that has a record.
  - So one refusal blocked those friends for that post on that phone for good, even after the server accepted the share.

## The fix
A `failed` record is an explicit refusal of the share's first POST. `reliableActions` records it only when nothing committed, so it has nothing to recover.
- **`shareDelivery.js`:**
  - `refusedShare(row)` recognises such a record.
  - `recipientDeliveryState(row)` lets a refused recipient be tried again, except one the server said can't access the post.
  - `deliverShares` clears a refused record and sends that recipient afresh, as a new operation.
- **`MultiShareRecipients.jsx`:** when the sheet opens, refused records are cleared, so those friends are ordinary choices again.
- **`VerseShareRecipients.jsx`:** a refused record of the older single-share kind is cleared the same way, so the sheet opens on the normal picker.
- **Unchanged:**
  - Uncertain records (`unknown`, `sending`) keep their protection, since they may have been sent.
  - The saved-operation rule (`shareDeliveryState`) is unchanged; its existing tests pass.

## Checks
- **New tests:** `src/platform/shareRefused2219c.test.mjs`, 5:
  - recognition;
  - the recipient state;
  - a refused recipient sends afresh (old record cleared, a new operation prepared and sent);
  - an uncertain record is never cleared or re-sent;
  - a fresh refusal shows the try-again state.
- **Existing:** the share delivery suites 18/18 (`shareDelivery`, `feedBatch3`, `mainBatch5MediaSections`).
- **`npm run test:mobile`:** 745 tests, 741 pass, 0 fail, 4 skipped. ESLint is clean on the changed files.
- **A16 (test build):**
  - **Build:** tree `bdbc6dc5`, bundle `index-Q0ePO1Sb.js`, APK `02862E4A…6544D`. Installed in place; first install 2026-10-01 kept.
  - **Before the sheet opened:** the phone held 3 failed records for post 3529.
  - **After opening it** (a friend's Saved › the post › Share): **0** failed records, no failure on any friend row, and three ordinary choices.
  - **Selection:** selecting one friend enabled Send ("1 selected"). It was deselected again, and nothing was sent.
  - **Left:** on that open share sheet, for the owner's own send.
