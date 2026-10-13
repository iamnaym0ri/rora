# Feed Batch 1 release evidence

Production work is complete; these are execution records, not instructions to repeat the rollout. Read `rollout-receipt.json` first. Source is pinned to S ad5159af8b7157ff8a38319a364ca6b833403191 and phone build R aa0044689e4a893eb059b29e0f032c54745fc98a.

`production-prerequisites-initial-route.json` preserves the initial operator-host DNS failure for Railway private endpoints, before SQL. The successful prerequisite pass used the existing operator Tailscale endpoints after checking credentials/database against actual API variables; no production environment changed. API service-key reads and deployed HTTP reads establish actual runtime access separately from the admin catalog check.

`execution-record/` archives the scripts actually used. They contain operator-specific paths and can mutate production if executed; do not rerun them as tests. The HMAC fingerprint key and all credentials/cookies are deliberately excluded. A new short-lived ordinary fixture50 session was used for five GETs and removed; no owner session, social row or notification was generated.

Requests were finite (five HTTP GETs), not a pagination census. Reader works and Feed routes do not necessarily enforce the supplied limit query; receipts retain actual returned counts (3 works, 26 packets). Saved/discussion responses were empty for the eligible fixture, so positive saved-row mapping, positive Showcase HTTP, writes/recovery and native notification delivery remain source/isolated or device evidence limitations.

The copied matching reviews are immutable evidence from review9b576644 and review195c68f. Their historical authorization-pending wording is superseded by owner authorityaa51c95e and this successful execution receipt. Tests were carried through exact source-tree equality, not rerun here. The unexplained session-reset/zero-height assertion remains open for bounded device observation.
