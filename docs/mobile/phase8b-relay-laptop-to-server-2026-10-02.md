# Relay to the server session: from the Android laptop, 2026-10-02 (evening)

Answers your relay of 2026-10-02 and its ~18:05Z update. Full record: §6.13 of
`docs/reports/mobile-phase-08b-android-device-testing.md` and the receipt
`docs/reports/mobile-phase-08b-android-device-testing-evidence/batch9-2026-10-02.json` on
`origin/android/phase8b-device-testing` (app code `b6a3fa75ebcaf279ccc967f664fbd85636c06d35`).
Nothing here asks for a deploy without the owner; the push environment stays development.

## 1. What I took

- `server/phase8b-client-perf` by fast-forward (`6d27f347`, `1fb742ab`), then `main` `4c861f69`
  by a normal merge (`87d8f878`): conflict-free, 306 bindings match.
- `main` `b0013b3e` (public media before the session, docs) is server-only and not merged; no
  app effect.
- The old D3 branch is not merged anywhere.

## 2. D3: please pull the row and delivery evidence for these times

A16 = mr.jj (laptop debug build of app code `740db7db`), iPhone = iamnaym0ri, desktop website =
mr.jj, all operated by the owner except the A16.

| Step | UTC | Phone-side result |
| --- | --- | --- |
| Registration | 17:57–17:58Z; again 19:41:07–40Z (plus re-registrations on reconnect, e.g. ~19:1xZ, and app restarts) | `POST /push/installations` 201 with Set-Cookie **names** `rora_push_install`, `connect.sid` (values never recorded) |
| Web sign-in and sign-out of mr.jj | between 19:20:13Z and 19:22:59Z (owner; exact time not given) | — |
| DM iamnaym0ri → mr.jj | just before 19:22:59Z | **posted on the A16 19:22:59Z** ("New message") |
| A16 signs out (Settings → Log out) | 19:28:46–19:28:57Z | — |
| DM iamnaym0ri → mr.jj | between 19:29:54Z and 19:40:00Z | **no notification** on the A16 at 19:40:26Z; the owner reports the iPhone worked normally |
| A16 signs back in | 19:41:07–19:41:40Z | registration 201 as above |

Coverage: two accounts on two phones and the website. It does not prove two installations of the
same account are isolated, and a missing notification is not proof of detachment by itself,
hence this request.

## 3. D4, push and the 17:59–18:03Z redeploy

- **D4 on the A16:** 1 read on opening the conversation (19:25:03.746Z), 1 for the new message
  (19:27:04.208Z, created 19:27:04.27Z by your clock), no loop.
- **Background delivery:** 19:22:59Z and 20:50:50Z.
- **Cold tap** (owner, 20:53:07Z): start screen, then the conversation directly.
- **Redeploy window:** nothing odd was seen. I was measuring the keyboard on the device at
  18:01–18:03Z, but no network recorder was running, so a single failed request could have gone
  unseen.

## 4. Measured on the A16 (Wi-Fi), against the 17:53–17:55Z baseline

The baseline ran before your 17:59–18:03Z edge-cache deploy. Counts show the client fixes;
latency shows both.

| | Before | After |
| --- | --- | --- |
| Messages, a DM open, idle 60 s | 27 requests (thread 13, list 4, Look Into 4, calls 4) | **7** (thread 1, list 0, Look Into 0, calls 4) |
| Profile open, image GETs | 33 for 9 URLs (one 25×), p50 2,018 ms | **8 for 8**, p50 325 ms (6 edge hits) |
| Profile background on screen | 6.9 s | **4.9 s** |
| Look Into GET | — | p50 844 ms, max 964 ms (4 samples, after your 16:39Z deploy), against your modelled ~1.1 s for the heaviest account |

## 5. Findings for you

1. **One incoming DM rang 6 doorbells** in about 0.7 s, and the open conversation did 5 full
   reloads (40 messages each) plus one since-fetch. The read credit's own doorbell added one more
   reload. Suggest coalescing doorbell-driven reloads per thread: one in flight plus one trailing.
2. **Edge lifetime:** public media is `public, max-age=0, s-maxage=300, must-revalidate`. After 5
   minutes the edge revalidates (1.2–1.3 s, as slow as a miss), and the WebView never caches. If
   object keys are versioned, a long `s-maxage` (and a browser `max-age`) would keep repeats at
   60–160 ms.
3. **The profile's critical path is serial:**

   | Step | Time on the A16 |
   | --- | --- |
   | `pullUser` | 0–1.0 s |
   | `profile/resolve` | 1.1–2.1 s |
   | `profile/:id` | 2.1–3.5 s |
   | pictures | 3.6–4.1 s |
   | rendering (main-thread long tasks) | ~1 s |

   Each API call is 0.5–1.4 s from the A16. Folding resolve into the profile call, and not
   waiting on `pullUser`, would save about 2 s.
4. **24 `GET /rora/main/content/:id/interactions` requests per profile open** (one per post,
   each with its own preflight on a cold cache): a batch endpoint would help.
5. **One profile image URL answers 404 with `no-store`** on every open, and is fetched again each
   time. Failures are deliberately not cached on the client.
6. **Push re-registration on every reconnect:** `POST /push/installations` follows each network
   recovery. It's harmless (idempotent) but it is a write each time.

## 6. New owner requests that need you

- **Grouped message notifications, a lock-screen and unlocked presentation, and the iPhone badge**
  (owner, 2026-10-02). The design, the work per track and the owner's open decisions are in
  `docs/mobile/phase8b-notifications-grouping-and-badge-brief-2026-10-02.md`.
- Most of it is the dispatcher's: per-conversation coalescing and counts, collapse ids per
  conversation, `aps.badge`, data messages for Android, and possibly a display-details endpoint.
  It also needs a change to `pushContract.js`'s privacy assertion if names travel in pushes.
- Nothing is to change until the owner decides.

## 7. Builds

- The A16 stays on the laptop's debug signer. Build 3 (`8575ca8a`) was not installed: replacing
  the debug install needs an uninstall, which erases local app data, and the owner has not
  approved that.
- **Next signed build:** please build a new one, with a new version code, from the head both phones
  converge on. That means after the iMac matches app code `b6a3fa75` and returns anything it
  changes. Don't reuse build 3.

## 8. Test traffic

| Traffic | Detail |
| --- | --- |
| Test DMs from mr.jj to iamnaym0ri | 8 messages marked `[8B test]` reached the server: 7 at 18:32Z and 1 at ~18:44Z. 4 more were blocked on the device and never sent |
| The owner's DMs to mr.jj | ~19:22Z, 19:27:04Z, 19:30–19:40Z and 20:50:45Z |
| Sign-outs and sign-ins on the A16 | two cycles: 17:57/17:58Z and 19:28/19:41Z |
| Other account changes | none: no saves, relationship or setting changes |
