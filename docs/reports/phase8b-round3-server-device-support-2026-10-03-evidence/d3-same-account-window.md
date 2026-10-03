# D3, same account on two phones: one coordinated window

**Purpose.** When the same account (mr.jj, 30) is signed in on both phones, signing out on the A16 must detach only the A16. The iPhone stays attached and keeps receiving notifications. This cannot be inferred from the earlier different-account logouts, or from a notification that simply did not appear.

**Run it after** the round 3 server fix (`86c7f502`) is live. That fix changes how `/logout` detaches: it deletes the session first, then performs a session-scoped detach and waits for it.

## Roles

- **The A16 session drives.** The iPhone and the server only observe.
- **The server runs nothing that changes state during the window.** It only reads, after the window closes.
- **Nobody sends any other DM to mr.jj during the window.**
- **Recipient thread closed everywhere.** The website→mr.jj thread stays closed on both phones throughout. An open thread suppresses its notification.

## Steps (record UTC for each)

1. **iPhone:** sign out of iamnaym0ri (28), then sign in as mr.jj (30). Bring the app to the foreground once so it registers, then background it. This is an account replacement on the iPhone: under r5 it clears that phone's notification state.
2. **A16:** already mr.jj. Foreground it once so it registers, then background it.
3. **Website (iamnaym0ri, 28):** send `[8B test] D3-a` to mr.jj. Expect a notification on both phones; record what each shows.
4. **A16 only:** Settings → Log out. Wait for the login screen.
5. **Website:** send `[8B test] D3-b` to mr.jj. Expect a notification on the iPhone only; the A16 shows nothing. Record both.
6. **Restore:**
   - the iPhone signs out of 30 and back into iamnaym0ri (28), then foregrounds once;
   - the A16 signs back into mr.jj (30) and foregrounds once.
7. Send the owner the window's start and end times (UTC, with a minute's margin) for the server.

## Server, after the window (read only)

```
node --env-file=<backend .env> docs/reports/phase8b-round2-server-closure-2026-10-03-evidence/d3-same-account-correlate.mjs --from=<start> --to=<end>
```

The script makes five assertions:
1. D3-a was accepted for both phones;
2. between the two sends, only the A16 was detached, with reason `logout`;
3. the iPhone's mr.jj installation was not detached;
4. D3-b was accepted for the iPhone only;
5. exactly two website messages fall in the window.

The server adds the installation state transitions (revision, `session_ref` set, detached reason) and each delivery's provider result to the round 3 report. Message bodies, tokens and full ids are never printed.

**Protocol note.** Unless v2 activation (28,30) has happened before the window, both phones receive protocol 1 (fixed generic text). The report records which protocol was in effect.
