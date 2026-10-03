# Operator note: sign-outs that may have been undone before 2026-10-03 07:58Z

For the owner. This note has not been sent to anyone, and the draft below goes out only if you decide to send it.

## What happened

Until the round 2 server package went live (`f41efaf8`, API live 2026-10-03 07:58:33Z), express-session wrote a request's session back to the database when the request ended. Two kinds of request could therefore re-create a session that "Sign out other devices", "End this session", a password change or a password reset had just deleted:
- a request already in flight at the moment of the revocation;
- a realtime stream that closed afterwards.

The old cookie then kept working.

Since `f41efaf8`, a session read from the store is written back with UPDATE only, so a late write after a deletion is dropped. Round 3 (`86c7f502`) also stops a registration in flight from re-attaching a signed-out phone to push notifications.

## What cannot be repaired automatically

There is no record of which sessions were re-created. The session row carries no creation time in the clear, and revocations write no database audit row. A re-created session looks exactly like the session it replaced.

What can be measured:
- The API's retained logs cover the deployments from 2026-10-02 16:11Z onward. They contain **no** "Other sessions revoked", "Session revoked", "Password changed; other sessions revoked" or "Password reset; all sessions revoked" events.
- The query method was checked against a known log line, found once at 07:58:30Z.
- Logs before 2026-10-02 16:11Z are not retained, so earlier exposure is unknown.

## Advice (operator)

- Anyone who used **Sign out other devices**, **End this session**, or changed or reset their password **before 2026-10-03 07:58Z** should do it once more. A sign-out now sticks.
- **The owner's own accounts (28, 30, 54):** do this only between device test windows. Revoking other sessions signs out the test phones and detaches every push installation of that account, which would silently break a running push or D3 test.
- Agree a moment with the device sessions, revoke, then let both phones sign in again before the next measured scenario.
- No mass revocation and no message to members was sent under this brief.

## Draft message for owner review (not sent)

> **A security improvement to signing out.** We fixed an issue where, in rare cases, signing out other devices or changing your password might not have ended every session. If you used "Sign out other devices" or changed your password before October 3, please do it once more from Settings → Account security. Nothing else is needed.
