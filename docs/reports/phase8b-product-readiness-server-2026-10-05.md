# Product readiness — server, 5 October 2026

Living report. **ACTIVE / Main**, not MAIN_SERVER_STABLE, M or product ready.
The replacement `rora/docs/parking.md` governs this continuation. Original dirty
owner checkouts remain preserved. This assigned worktree was clean at startup.

Current deployed source is `6b88d0c3a341061a2e078bde50852f3663331330`, independently
confirmed through live health. API `cd791c02-64ad-44c0-82d0-670b90ad90f0` and
dispatcher `6bd19e4a-29e2-41b4-a78f-b8eb9007e66d` retain the prior rollout receipt.
The unchanged embedding service retains its previous source. Health is not a
provider inference or phone acceptance test.

Published docs successor `38a910cf85739dd9a7cbfd81f47aa73e2f0c43fb` has tree
`ddab02935de4bf8b88e25a8287d8eb073b8e3985`, identical to preserved local starting
commit `08d817cad81743ee3930e14dfecb474a9af4319c`. Git SSH/HTTPS transport currently
has no working authentication; the existing GitHub connector reads/publishes Git
objects and refs. No access was requested again.

Work in progress:

- Persistent Main posts: smallest additive authorized profile query and exact
  contract; shared UI remains Android-owned. Keep Verse-library profile and Feed.
- Deletion: reproduced a separate database partial-failure defect on the isolated
  current schema. Failing the final post DELETE leaves the post but removes its
  saves, likes and comments. Transactional RPC repair and scoped migration proof
  are underway. Prior CDN failure/durable cleanup proof remains valid.
- Inbox: current implementation validated against the contract; document exact
  counts/error/snapshot behavior and prevent unsafe automatic expiry retries.
- Named-window read-only correlation tooling and current Verse/API inventory.

Peer inputs were read from published Android head
`7e7765cd3da3052877e6f2009e409ad25ebb4356` and iOS head
`698541d335a5f715cb8fa8445f2dd7423f58ccbc`. The latter is the actual build-helper
commit, descended from report `5124908aae2600d4367b008e860a20261a454e19`, native
text-size change `04ffe41f0274487fa8f3829746c8bdc9b32edff5` and B merge. The helper
commit is not `5124908a`. No product-readiness peer status receipt was yet present.
Phone reports describe A16 `a8bda4575b7af72dc44712ade4980cad3f63f7cc` and iPhone
B `6397f654d895604caede416f54693beeedb30b41`; matching source is **not established**.

Prior real-root evidence and cleanup of fixtures 3471/3472 are retained. New
verification uses configuration-only synthetic data. W-A/W-I/W-S/W-M require
named device windows and actual phone/second-viewer evidence. No phone verdict,
sound, rendering, installed source or reserved window is inferred from traffic.

The live status is `docs/mobile/product-readiness/server-status.json`. This report
will be updated in place as fixes, contracts, deployments and dependencies settle.
