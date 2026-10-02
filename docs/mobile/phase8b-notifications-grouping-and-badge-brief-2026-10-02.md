# Phase 8B: grouped message notifications and the iPhone badge (brief, 2026-10-02)

From the Android device session on the owner's laptop. The owner asked for three things while
testing push on 2026-10-02. None is implemented yet: each needs the server's push dispatcher
and both apps. This brief states the current design, a proposal, the work per track and the
decisions only the owner can make. No code, deploy or push-environment change comes with it.

## 1. What the owner asked for (owner's words, lightly trimmed)

1. **Grouping.** "for each message u sent, it sent one notification which is inefficient so for
   messages sent within a short time frame the notifications should say u have N new message,
   capping at 9 which goes 9+ messages."
2. **Lock screen versus unlocked.** "on the lock screen it shows the rora logo and that the user
   has n messages (which get grouped if sent multiple within a short time) but on the home page
   instead of showing the rora logo it show the pfp of the sender and then title says {username}
   sent you m new message (same grouping rules apply)."
3. **The app-icon badge on the iPhone.** "i noticed it shows the red circle on the app top right,
   like number of notifications ... i want the same behaviour implemented on the iphone build as
   well."

## 2. How it works today

| Part | Today |
| --- | --- |
| What triggers a push | Every stored DM gives each other participant one `direct_message_received` inbox event (`pushArch/dmNotificationProducer.js`), and every event one push |
| Wording | Fixed per event type in `pushArch/pushContract.js`: "New message" / "You have a new message." |
| Names and pictures | **Never in a push, by contract.** `assertPayloadIsPrivacySafe` runs on every send and refuses a username, an `@`, a URL or any copy not in the fixed table. Reason given in the contract: a push leaves Rora (Apple, Google), may sit on a lock screen and cannot be recalled. It says any change is "a separate product decision with its own privacy review" |
| Replacement | `collapseId` = `e<eventId>`: only a retry of the same event replaces itself; each message is its own notification |
| Android | An FCM *notification* message: Android draws it itself when the app is not in front (channel `rora_notifications`, `visibility: PRIVATE`, tag = collapse id). The app never sees it, so it cannot add a picture, a count or a lock-screen version |
| iPhone | An APNs alert with `thread-id` = `rora.<category>` and `apns-collapse-id`. **No `badge`**, so the icon shows no count |
| The Android badge the owner saw | Samsung's launcher counts the app's notifications in the shade. Nothing in Rora sets it; it follows the notifications |

## 3. Proposal

**A. One notification per conversation, updated as messages arrive (server).** For each
recipient and conversation, a push carries the number of that conversation's messages they have
not read (from the seat's read position), shown as "N new messages", capped "9+". A new message
replaces the conversation's current notification instead of adding one: Android tag and APNs
collapse id per conversation. The run starts again once the conversation is read, or after a
quiet period. Proposed: **10 minutes**. The first message of a run alerts. Updates inside the run
replace it quietly:

- iPhone: `interruption-level: passive`.
- Android: the app re-posts it with "alert only once".

**B. Locked versus unlocked.** The phone, not the app, decides what a lock screen shows (iPhone:
*Show Previews*; Android: *sensitive notifications*). Rora can supply both versions:

- **Android (laptop):**
  - The server sends a *data* message.
  - The app draws the notification itself:
    - the sender's picture and name;
    - "sent you N new messages";
    - a public version for the lock screen (Rora icon, "N new messages").
  - Android shows the public one when the user hides sensitive content on the lock screen.
- **iPhone (iMac):**
  - A Notification Service Extension turns the push into a *communication notification*: the
    sender's picture and name, Apple's messaging style.
  - The category's hidden-preview text becomes "%u new messages" with the Rora icon. iOS shows it
    whenever previews are hidden, for example "When Unlocked" before Face ID.

**C. Where the name and picture come from: a privacy decision.** Either:

1. **In the push**: the server adds the sender's username and a picture address to the payload.
   It's simplest, but Apple and Google then carry the name. The contract's check has to change.
2. **Fetched by the phone after the push arrives (recommended)**:
   - The payload stays opaque, as now.
   - The Android app (in its messaging service) and the iPhone (in its extension) ask Rora for the
     event's display details, signed in as the device's own account.
   - Rora answers only if that account owns the event, using the same attachment-tag rule taps
     already use.
   - Names never pass through Apple or Google.
   - More work: the iPhone extension needs the session shared through the app group's keychain.

**D. Badge (iPhone parity).**

- **Server:** puts the recipient's unread total in `aps.badge` on each alert, using the same
  counters as the dock badges.
- **iPhone app:**
  - sets the badge from those counters whenever it opens or reads something;
  - clears it at 0;
  - the badge permission is already requested (`presentationOptions` includes `badge`).
- **Android:** launchers keep counting notifications. With grouping, the app sets the
  notification's number to N so Samsung shows the count, not 1.

## 4. Work per track (after the decisions in §5)

| Track | Work |
| --- | --- |
| Server | Per-conversation coalescing and counts in the dispatcher; collapse id and tag per conversation; `aps.badge`; Android data messages for app-drawn notifications; for option C2, an endpoint returning an event's display details to its owning account; contract and privacy-test changes; staged deploy with the owner's approval |
| Android (this laptop) | A Firebase messaging service that draws the notification (picture, name, count, public lock-screen version, alert-once updates) and hands taps to the existing tap path; keep cold-tap and dedupe behaviour; device tests: background, killed, locked, cold tap, account switch |
| iPhone (iMac) | Notification Service Extension (new target, App Group, keychain sharing), communication-notification entitlement and provisioning, INSendMessageIntent with the sender's picture, hidden-preview placeholder, badge sync on open and read; device tests as above |

## 5. Decisions for the owner

1. **Names and pictures:** in the push payload (C1) or fetched by the phone (C2, recommended)?
2. **The run length:** 10 minutes, or another value? Does reading the conversation end the run
   (recommended)?
3. **Alerts inside a run:** only the first message makes a sound (recommended), or every one?
4. **The badge number:** unread messages only, or messages plus other notifications (friend
   requests, Verse activity), matching the dock?
5. **"9+":** applies to the notification text. The iPhone badge shows the real number, as iOS
   apps do. Agree?

Until these are settled nothing changes: one push per message, fixed wording, no badge on the
iPhone.
