# Website live — handoff for Android, iPhone and coordinator

**SERVER_PREFLIGHT_READY for W-A/W-I, including website cases.** The owner-requested website release is live and verified. The deployment reason for deferring browser checks is removed. This updates the earlier C0/website-blocked receipts; no physical acceptance case is marked passed by this handoff.

Release became READY on **6 October 2026 at 14:34:58Z (07:34:58 PDT)**. Both https://rorasocial.com and https://app.rorasocial.com return HTTP 200 and the same new bundle. Reload the browser before taking the window's baseline; do not change either phone account or install another build for this website-only release.

| Surface | Exact baseline |
| --- | --- |
| Website production source | `e913970e5d3b1c832f7a988f547eb0faa2b8b3f5` on main |
| Vercel release | `dpl_HEQbXXKpqdxCPSaQzULBv2x1eHiS`, READY |
| Public JavaScript | `/assets/index-u7rCeL4Q.js`, 4,167,317 bytes; SHA-256 `98db32312cbbfa4c2b5561b5121ade27d33c07845722c7e544e4edd216c94d1d` |
| Backend and push dispatcher | `256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1`, unchanged and healthy |
| Shared installed phone source | C5 `be3ba72de6b59665fafd4b3652d68412eba85fdc` |
| Android | A16 pr-8, mr.jj (30); installed receipt `095127156998d81f02435c0600a868942c1714ea` |
| iPhone | iamnaym0ri (28); C5 via docs-only merge `a835b42fb66d14f1b943d2123ce10130244c438d`; installed receipt `6d86117028c61fec2c0081079e3363d514ff69bd` |

The deployed website incorporates the reviewed Main retirement, menu, history/navigation and inbox work: no Main tweet/post composer or profile Posts surface; Settings logout remains; Verse Create remains; older DM history loads automatically; inbox identities/grouping and the C5 captured-snapshot dismissal repair are included. Expired actions refresh and require a renewed explicit action, with no automatic replay using a fresh token. The unavailable historical friend request stays non-actionable because its actor is ineligible; its actor/request records still exist. Newer backend fixes remain in place.

Five browser checks passed against the new public bundle: Main retirement/Settings logout at three widths, Verse/profile behavior, and inbox r2 read-only opening plus expiry/renewed action. These used synthetic API fixtures and denied other traffic; they are **not** live read-elsewhere, notification or physical-device proof. The prior build, 18 synthetic browser journeys, 45 inbox checks and backend validations remain carried evidence.

For the coordinated windows:

- On the owner's **START W-A**, Android leads and iMac automation stays paused. Include W-A step 6, browser read-elsewhere as mr.jj, on this website. Confirm C5/pr-8, account pair, controller exclusivity and fresh unread counts at start. Website changes alone require no new phone build.
- On **START W-I**, iMac leads and Android pauses. Include the corresponding browser read and dependent baseline checks (steps 10/11). Actual sound/wake, badges, grouping, re-alert and taps still require the planned phone evidence.
- The affected W-S normal-session UI/browser-peer cases are now runnable on this website. Exact-target identification and the original owner cue remain required before any session mutation.
- Server collector is **STOPPED**, ready for bounded read-only correlation on the agreed start cue. Segments are at most 90 minutes and stop on end/pause/source change/error/truncation. No window has been started by this release.
- Root admin was valid at 06:02Z but its current saved session returns 401 at 14:41Z. Reauthenticate privately before the named W-M moderation action. This does not block W-A/W-I; full moderation readiness is not claimed.

The 14:41Z read-only check confirms both ordinary phone sessions and protocol-2 bindings remain active on the correct accounts. Installed binaries are carried device-lead receipts, so the leads must freshly confirm the physical phones at the start cue. Android's locally prepared, unpublished C6 is not this baseline.

Deployment freeze resumes now for the reserved windows. All three Vercel project guards remain `git.deploymentEnabled:false` on main and the three active track branches. All seven connected Railway services still have Git autodeploy disabled. Only this one deliberate frontend deployment was created after controls; landing, waitlist, API and dispatcher were not redeployed. Preserve the guards in future source handoffs. The owner/coordinator selects meaningful release batches; routine commits and reports do not trigger releases. Deliberate releases still count toward provider limits.

Server root access before W-M and the actual coordinated acceptance cases remain outstanding. Main completion, broader Verse readiness and store readiness are not claimed. Report results to the coordinator through the owner.

Evidence: `phase8b-website-live-phone-test-handoff-2026-10-06-evidence/`. Previous website rollback target: `dpl_fvFkcDu1o8j7gTJR8mrdAFzcgwen` (C0 `77ffc6d8`). No new migration or production environment change was needed.
