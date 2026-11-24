# #2744: Back loops between Forgot password and Log in (android, 24 Nov 2026)

**Status: FIXED** on `android/refine`: 2620c275d (code and tests), 7d20b5f05 (bindings). Not installed: the fix ships in the next small phone release.

## The owner's report
"When I try to log in and click forgot [password] I can't go back to [the] profile section, because when I keep clicking or swiping back it just alternates between the forgot password page and main login."

## Cause (reproduced on the A16, installed 2.2.19z, account 28)
1. Forgot password's "Back to log in" was `<Link to="/login">`. It **pushed** a new Log in on top of Forgot password.
2. Any single step back from that Log in landed on Forgot password again. That covers the Back key, the add-account swipe and the arrow.
3. Forgot password had no way back of its own. The add-account arrow and swipe showed only on Log in, Create account and profile setup, and an iPhone has no Back key. So the way out was the same link, which pushed again.

| Step (installed build, `before-installed.json`) | Path | History index |
|---|---|---|
| The profile (sheet open) | /profile/&lt;own&gt; | 13 |
| Add account | /login?account=add | 14 |
| Forgot password? | /forgot-password (no arrow) | 15 |
| "Back to log in" | /login | **16** (pushed) |
| Back | /forgot-password | 15 |
| "Back to log in" | /login | 16 |
| Back | /forgot-password | 15: the loop |

The Back key alone, without the link, walked out correctly (Forgot password, then Log in at 14, then Profile at 13). The trap needed the link. On an iPhone the link was the only way out.

## Fix
- **`stepBackTo` (`src/platform/addAccountGestures.js`).** A link to the screen this one was opened from steps back one entry (`navigate(-1)`) instead of pushing that screen again. Every link between the sign-in screens now carries `fromScreen(<screen>)` (router location state), signed in or not:
  - Forgot password: "Back to log in" (it also keeps `account=add` while adding an account);
  - Log in: "Forgot password?", "Set a password instead", "Submit an appeal", "Create an account", "Join the waitlist", "Continue signup";
  - Create account: "Log in" (before, only while adding an account);
  - profile setup: "Log in";
  - the appeal page: "Back to login" and "Return to login".
- **`inAddAccountFlow` (`src/platform/accountSwitch.js`).** Forgot password reached from the add-account flow keeps the flow's arrow, swipe and slide (`AccountSwitchHost.jsx`), one step of history at a time.
  - It shows only while this tab's flow for the signed-in account is remembered.
  - The appeal page doesn't get the arrow: it has its own layout. Its links got the step-back fix.
- **Unchanged:** Android's Back key handling (`NativePlatformBridge.jsx` / `historyBack.js`), so a signed-out cold start (Log in at index 0) still minimizes Rora on Back. All the redirects into Log in (session expiry, the account gate, profile entry, Settings) already use `replace`. No `pushState({})`.

## Sibling flows checked
| Flow | Before | After |
|---|---|---|
| Log in ↔ Create account, adding an account | already stepped back (2.2.19n `cameFrom`) | unchanged |
| Log in ↔ Create account, signed out | each link pushed, so the entries piled up (Back alternated until they ran out) | steps back: at most one of each |
| Log in ↔ profile setup ("Continue signup" / "Log in") | pushed | profile setup's "Log in" steps back when Log in opened it |
| Log in ↔ the appeal page | pushed both ways (same loop) | steps back |
| Verification code (sign-up), 2FA code, reset-code step | in-page steps (component state, no history entries): no loop | unchanged |

## Verification
- **Tests:** `node --test src/platform/authBackLoop2744.test.mjs src/platform/addAccountNav2219n.test.mjs src/platform/accountSwitch2219n.test.mjs` gives **34/34** (7 new).
  - The owner's loop is modelled on a router history: before, it alternates; after, it walks out.
  - Also covered: signed out (back to index 0, so Android minimizes); Forgot password opened first; Log in ↔ Create account never pile up; the appeal page; `stepBackTo`; `inAddAccountFlow`; the wiring in all six pages and the host.
  - One existing pin was updated: accountSwitch2219n N10, where the host now uses `inAddAccountFlow`.
- **Bindings:** ForgotPassword, Login, Register and RegisterComplete were rebound. `checkBindingsAtRef.mjs C:/rw/refine HEAD` gives 356/0.
- **Compile:** the mobile Vite build with the release env, `--base https://l04.invalid/`, built OK in 24 s (entry `index--cD9eULl.js`).
- **On the A16, as 28, without an install:** the bundle was served into the running app over CDP, with the app's own origin and session.
  - Navigation taps, the real Back key (`input keyevent 4`) and real swipes (`input swipe`) only. Nothing typed or submitted, no account switched.
  - Each scenario: Profile, then Add account (Log in at 14), then Forgot password (15, **arrow shown**), then two steps back:

| Way back (`after-served.json`) | 1st step | 2nd step | History length |
|---|---|---|---|
| "Back to log in" link, then Back key | /login?account=add at 14 | /profile/&lt;own&gt; at 13 | 16 → 16 |
| Swipe to the right, twice | /login?account=add at 14 | /profile/&lt;own&gt; at 13 | 16 → 16 |
| The arrow, twice | /login?account=add at 14 | /profile/&lt;own&gt; at 13 | 16 → 16 |
| Back key, twice | /login?account=add at 14 | /profile/&lt;own&gt; at 13 | 16 → 16 |

  - 28 stayed signed in throughout (device accounts 2, the active one unchanged).
  - Forgot password with the arrow: `forgot-arrow-served.png`.
- **Not run on a device:** a signed-out cold start and a session expiry (both need a sign-out of 28, which isn't allowed). These are covered by the unit model and the unchanged Back-key code. The iOS edge swipe is Rora's own swipe (the same `AccountSwitchHost` code proven above); the iMac can confirm it on the iPhone with the release.

## Phone
Left on the installed 2.2.19z (entry `index-DhS6XUMK.js`; the served bundle was dropped by a reload): account 28, the Joined feed (`/main/feed`) at the top, nothing open, stay-awake 2, lock released.

## Evidence
`docs/reports/refine-2744-auth-back-loop-android-evidence/`:
- `before-installed.json` and `after-served.json`: history per step, own profile path scrubbed;
- `forgot-arrow-served.png`;
- `fp2.mjs` (the serve and the scenarios) and `fp3.mjs` (the screenshot). Both use `../refine-list04-android-evidence/l04cdp.mjs`.
