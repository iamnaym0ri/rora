# Update038 — R6 iPhone corrected journeys complete; return responsiveness finding open

Installed R `e2f197d765429027857ca5ad7f6e08b3dc7d7ec7`; C `83cbad5a703c9b3f9600df0d21e36af24e942f06`; combined frontend `98fae4b653b36f9c7a0b3886e22a026306d190ba`; root `a97ac162fb932e3b850bc2cf71cd26cfadcd4589`. Account28/iPhone11/iOS27. R6 installation/preflight PASS remains published `ec9f680b3909c7172b91d74e5e9cca3d4fc15678`; no rebuild, replacement or source change during these journeys.

## Physical disposition

| Case | Result | Evidence and limits |
|---|---|---|
| Sideways cold launch / first-frame portrait | PASS, owner observed | Owner replied “yes it does stay vertical , the fix worked” to the R6 cold-launch/rotation-lock-off prompt. No frame timing measured; completed result carried, not repeated. |
| Existing message309/thread2 fullscreen → rotate → close | PASS, scoped owner and geometry | Owner: “its all good.” Same video remains visible and transition accepted. Initial/final videoY245.765625; scrollTop6753; viewport414×896; scroller689/content7442. Video paused/inline afterward. |
| MY LIBLARY / References → Verse → return | PASS for destination/position only | Native work discussion v:303/work:3452, unread0, canMarkRead=false. Owner confirmed return to same conversation; rows132/131/130/129 and their Y positions exactly match before/after. |
| Look Into return responsiveness | FAIL, owner reported, untimed | Owner: “it does but not instant,” clarified “Several seconds or a freeze.” New IOS-R6-LOOKINTO-RETURN-LATENCY remains open. Overall affected acceptance is not PASS. |
| Cleanup | PASS with owner/system evidence split | Owner confirmed original rotation lock restored (previously ON) and parked on conversation list. DOM20:46:40.052Z shows list/list, no fullscreen/editor or retained trace. |

## Actual fullscreen sequence and limitation

Thread2/account30 counterpart hack3r was verified unread0 before opening; no new fixture, send or notification replay. Bounded local geometry/event trace armed20:06:11.958Z. Native presentationmodechanged to fullscreen20:07:15.819Z and beginfullscreen20:07:15.820Z both observed original position. Rotation and content-size/layout changes occurred under fullscreen. Inline event20:07:50.863Z and endfullscreen20:07:50.894Z observed restored position. A1770px displacement was recorded after exit at20:07:51.276Z, then restored at20:07:51.409Z (~133ms sampled interval, ~515ms after endfullscreen). This closes the persistent lost-video case for this retry, **not a claim of zero transient movement or frame-perfect smoothness**. Owner accepted the visible result.

Later touch/scroll and content-size changes after20:07:55 limit inference of uninterrupted no-input stability. Independent final snapshot20:10:06.261Z exactly matches the initial watched-video position. Trace automatically detached listeners10s after exit; result retrieved and global deleted. No persistent collector.

The documented synthetic pre-entry displacement limitation is retained. This real sequence records entry before the measured displacement; it does not certify every possible iOS initiating event order or all renderer/media combinations.

## New finding — IOS-R6-LOOKINTO-RETURN-LATENCY

Expected: normal Verse exit promptly restores the preserved conversation without a several-second wait/freeze.

Reproduction: installed R6/account28 → Main Messages → Look Into → MY LIBLARY/References (v:303/work:3452) → Enter Verse → normal Verse return/exit. The exact physical exit control was not instrumented; owner followed the normal-return instruction. Actual: correct References conversation and geometry restored, but owner reports several seconds or a freeze. Before snapshot20:44:10.805Z and after20:45:35.997Z establish identity/geometry, **not tap-to-render latency**.

Root cause is not established. Source triage: `verseNav.jsx` returnToDeepLinkOrigin immediately navigates with restore state. `MessagesSection.jsx` restoration waits for a matching lookIntoRows entry, then openLookIntoThread loads the thread. This is a loading/render path to measure, not a proven cause. The350ms telemetry race is on outbound entry and must not be mislabelled the return root cause. No source correction, backend blame, new trace replay or speculative competing repair. Relay to coordinator/Android shared-client owner for bounded timing investigation and batched repair if confirmed.

The native work fixture has only four rows and no overflow (scrollTop0, clientHeight=scrollHeight683). It does not certify older-reader anchoring, pagination, Jump or real user takeover. Work target retained; independent recipient target selection not exercised. Legacy Look Into DM/channel renderer return remain NOT_RUN on iPhone in this subset. Android's independently scoped pass does not close this iPhone latency finding.

## Preservation, cleanup and handoff

At20:45:47.010Z, working/durable journal hash `7042151ff343b8861e21750ae0f0961e1dbbf7e99dab0c7088a39778ecd2fe8d` matches installation. All three account28 drafts remain empty (main209, main2, aesthetic_club/work3452), zero action rows, durable transaction read complete and matching. No attachment or editor remains; video inline/paused, no retained trace. Only the current Web Inspector wrapper slot was visible and removed by successful wrapper completion. Final park snapshot20:46:40.052Z confirms conversation-list layer. Rotation restoration is owner-confirmed, not independently read from iOS settings.

No new sends/uploads/calls/Edit Save/live inbox/shared-fixture mutation/recovery fault, persistent collector, source patch, rebuild/reinstall or deployment. Normal reads/lifecycle traffic accompanied navigation; not a zero-network-write claim. Preserve Photo312/Video323, closed correlations and no-replay0947aa67/20dcb1ce. Website/main/production holds remain unchanged; no historical scripted checklist restart.

Coordinator action: reconcile scoped physical passes and safe completion; retain new return-latency finding and renderer/acceptance limits. Android owns shared-client investigation. No more owner actions are needed for this batch; next work follows natural exploration and coordinated batched fixes.
